import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  deleteFavoriteRecord,
  ensureStorageInitialized,
  exportFullBackup,
  getStorageInfo,
  patchFavoriteRecord,
  readAuthorizers,
  readClients,
  readConstants,
  readFavorites,
  readOffers,
  readTemplates,
  resolveStoragePaths,
  restoreFullBackup,
  upsertFavoriteRecord,
  writeClients,
} from './dataStorage';
import { createDefaultStation, createDefaultUnifiedOffer } from '../domain/migration';
import { resolveDefaultFavorite } from '../domain/favorites';

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('resolveStoragePaths separates databases and respects ENCO_DATA_DIR / DATA_DIR', () => {
  const root = '/srv/enco-app';
  const def = resolveStoragePaths({ cwd: root, env: {} });
  assert.equal(def.envSource, 'default');
  assert.equal(def.constantsFile, path.join(root, 'data', 'bazy', 'slowniki.json'));
  assert.equal(def.clientsFile, path.join(root, 'data', 'bazy', 'klienci.json'));
  assert.equal(def.authorizersFile, path.join(root, 'data', 'bazy', 'osoby-autoryzujace.json'));
  assert.equal(def.favoritesFile, path.join(root, 'data', 'bazy', 'ulubione.json'));
  assert.equal(def.offersFile, path.join(root, 'data', 'oferty', 'oferty.json'));
  assert.equal(def.templatesFile, path.join(root, 'data', 'oferty', 'szablony.json'));

  const custom = resolveStoragePaths({
    cwd: root,
    env: { ENCO_DATA_DIR: '/var/lib/enco-data', DATA_DIR: '/ignored' },
  });
  assert.equal(custom.envSource, 'ENCO_DATA_DIR');
  assert.equal(custom.dataDir, path.resolve('/var/lib/enco-data'));
  assert.equal(custom.clientsFile, path.join(path.resolve('/var/lib/enco-data'), 'bazy', 'klienci.json'));
  assert.equal(custom.favoritesFile, path.join(path.resolve('/var/lib/enco-data'), 'bazy', 'ulubione.json'));

  const fallbackEnv = resolveStoragePaths({
    cwd: root,
    env: { DATA_DIR: './persistent-db' },
  });
  assert.equal(fallbackEnv.envSource, 'DATA_DIR');
  assert.equal(fallbackEnv.dataDir, path.join(root, 'persistent-db'));
});

test('ensureStorageInitialized migrates legacy root JSONs once and never overwrites existing data', () => {
  const tmp = makeTempDir('enco-storage-mig-');
  try {
    fs.writeFileSync(
      path.join(tmp, 'clients.json'),
      JSON.stringify([{ id: 'c1', nazwa: 'Klient Legacy Sp. z o.o.', adres: '', miejscowosc_kod: '', osoba_kontaktowa: '', telefon: '', email: '' }])
    );
    fs.writeFileSync(
      path.join(tmp, 'authorizers.json'),
      JSON.stringify([{ id: 'a1', imie_nazwisko: 'Anna Kowalska', stanowisko: 'Dyrektor', telefon: '123', email: 'anna@enco.pl' }])
    );
    fs.writeFileSync(
      path.join(tmp, 'constants.json'),
      JSON.stringify({ typy_stacji: ['NZ-Test', 'BEK-Test'] })
    );
    fs.writeFileSync(
      path.join(tmp, 'offers.json'),
      JSON.stringify([{ id: 'o1', numer_oferty: '999/01/26', klient_nazwa: 'Klient Legacy Sp. z o.o.' }])
    );
    const legacyNzTpl = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 10/01/26');
    legacyNzTpl.stations[0].budynek.wymiary_dlugosc = '2.77';
    fs.writeFileSync(
      path.join(tmp, 'templates.json'),
      JSON.stringify({
        default_global: { id: 'tpl1' },
        '__default__:stacja_nz': legacyNzTpl,
      })
    );

    const paths = resolveStoragePaths({ cwd: tmp, env: {} });
    ensureStorageInitialized(paths);

    assert.equal(readClients(paths)[0].nazwa, 'Klient Legacy Sp. z o.o.');
    assert.equal(readAuthorizers(paths)[0].imie_nazwisko, 'Anna Kowalska');
    assert.deepEqual(readConstants(paths).typy_stacji, ['NZ-Test', 'BEK-Test']);
    assert.equal(readOffers(paths)[0].numer_oferty, '999/01/26');
    assert.ok(readTemplates(paths).default_global);
    const migratedFavs = readFavorites(paths);
    assert.equal(migratedFavs.length, 1);
    assert.equal(migratedFavs[0].stationType, 'NZ');
    assert.equal(migratedFavs[0].isDefault, true);
    assert.equal(migratedFavs[0].station.budynek.wymiary_dlugosc, '2.77');

    // Simulate user adding a client in separated storage AND an update dropping stale root files
    writeClients(paths, [
      { id: 'c2', nazwa: 'Klient Po Aktualizacji S.A.', adres: '', miejscowosc_kod: '', osoba_kontaktowa: '', telefon: '', email: '' },
    ]);
    fs.writeFileSync(path.join(tmp, 'clients.json'), JSON.stringify([]));

    // Re-running init after server update must preserve separated data
    ensureStorageInitialized(paths);
    const currentClients = readClients(paths);
    assert.equal(currentClients.length, 1);
    assert.equal(currentClients[0].nazwa, 'Klient Po Aktualizacji S.A.');

    const info = getStorageInfo(paths);
    assert.equal(info.isExternalDir, false);
    assert.equal(info.files.length, 6);
    assert.equal(info.files.find((f) => f.key === 'clients')?.recordCount, 1);
    assert.equal(info.files.find((f) => f.key === 'favorites')?.recordCount, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('favorites CRUD persists in /data/bazy/ulubione.json and keeps NZ & BEK defaults independent', () => {
  const tmp = makeTempDir('enco-favs-');
  try {
    const paths = resolveStoragePaths({ cwd: tmp, env: {} });
    ensureStorageInitialized(paths);
    assert.equal(readFavorites(paths).length, 0);

    const nzA = createDefaultStation('stacja_nz', 0, 'NZ Standard');
    nzA.budynek.wymiary_dlugosc = '2.10';
    const res1 = upsertFavoriteRecord(paths, {
      id: 'fav-nz-a',
      name: 'NZ210/240 – standardowa',
      stationType: 'NZ',
      isDefault: true,
      station: nzA,
    });
    assert.equal(res1.favorites.length, 1);

    const bekA = createDefaultStation('stacja_bek', 0, 'BEK Standard');
    bekA.budynek.wymiary_dlugosc = '2.50';
    const res2 = upsertFavoriteRecord(paths, {
      id: 'fav-bek-a',
      name: 'BEK – standardowa',
      stationType: 'BEK',
      isDefault: true,
      station: bekA,
    });
    assert.equal(res2.favorites.length, 2);

    // Add second NZ favorite marked default -> clears fav-nz-a default, preserves fav-bek-a default
    const nzB = createDefaultStation('stacja_nz', 0, 'NZ 3-drzwiowa');
    nzB.budynek.wymiary_dlugosc = '2.90';
    const res3 = upsertFavoriteRecord(paths, {
      id: 'fav-nz-b',
      name: 'NZ210/290 – 3-drzwiowa',
      stationType: 'NZ',
      isDefault: true,
      station: nzB,
    });
    assert.equal(resolveDefaultFavorite(res3.favorites, 'NZ')?.id, 'fav-nz-b');
    assert.equal(resolveDefaultFavorite(res3.favorites, 'BEK')?.id, 'fav-bek-a');
    assert.equal(res3.favorites.find((f) => f.id === 'fav-nz-a')?.isDefault, false);

    // Rename & edit station config on fav-bek-a
    const editedBekStation = {
      ...bekA,
      budynek: { ...bekA.budynek, wymiary_dlugosc: '3.20' },
      budynki: [{ ...bekA.budynek, wymiary_dlugosc: '3.20' }],
    };
    const patched = patchFavoriteRecord(paths, 'fav-bek-a', {
      name: 'BEK – rozbudowana NN',
      station: editedBekStation,
    });
    assert.equal(patched?.favorite.name, 'BEK – rozbudowana NN');
    assert.equal(patched?.favorite.station.budynek.wymiary_dlugosc, '3.20');

    // Re-read directly from disk to verify durable storage
    const onDisk = readFavorites(paths);
    assert.equal(onDisk.length, 3);
    assert.equal(onDisk.find((f) => f.id === 'fav-bek-a')?.name, 'BEK – rozbudowana NN');

    // Delete fav-nz-b
    const afterDelete = deleteFavoriteRecord(paths, 'fav-nz-b');
    assert.equal(afterDelete?.length, 2);
    assert.equal(resolveDefaultFavorite(afterDelete, 'NZ'), null);
    assert.equal(resolveDefaultFavorite(afterDelete, 'BEK')?.id, 'fav-bek-a');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('exportFullBackup and restoreFullBackup perform full and partial restores safely including favorites', () => {
  const srcRoot = makeTempDir('enco-src-');
  const dstRoot = makeTempDir('enco-dst-');
  try {
    const srcPaths = resolveStoragePaths({ cwd: srcRoot, env: {} });
    ensureStorageInitialized(srcPaths);
    writeClients(srcPaths, [
      { id: 'c-bkp', nazwa: 'Alfa Energia', adres: 'ul. Testowa 1', miejscowosc_kod: '00-001', osoba_kontaktowa: '', telefon: '', email: '' },
    ]);
    upsertFavoriteRecord(srcPaths, {
      id: 'fav-bkp-1',
      name: 'NZ Backup Wzorzec',
      stationType: 'NZ',
      isDefault: true,
      station: createDefaultStation('stacja_nz', 0, 'POST BACKUP'),
    });
    const backup = exportFullBackup(srcPaths);
    assert.equal(backup.schemaVersion, 1);
    assert.equal(backup.clients[0].nazwa, 'Alfa Energia');
    assert.equal(backup.favorites.length, 1);

    const dstPaths = resolveStoragePaths({ cwd: dstRoot, env: {} });
    ensureStorageInitialized(dstPaths);
    fs.writeFileSync(
      dstPaths.offersFile,
      JSON.stringify([{ id: 'keep-offer', numer_oferty: '777/01/26' }])
    );

    const partial = restoreFullBackup(dstPaths, backup, { includeOffers: false });
    assert.ok(!partial.restoredKeys.includes('offers'));
    assert.ok(partial.restoredKeys.includes('favorites'));
    assert.equal(readClients(dstPaths)[0].nazwa, 'Alfa Energia');
    assert.equal(readFavorites(dstPaths)[0].name, 'NZ Backup Wzorzec');
    assert.equal(readOffers(dstPaths)[0].id, 'keep-offer');

    const full = restoreFullBackup(dstPaths, backup, { includeOffers: true });
    assert.ok(full.restoredKeys.includes('offers'));
    assert.equal(readOffers(dstPaths).length, backup.offers.length);
  } finally {
    fs.rmSync(srcRoot, { recursive: true, force: true });
    fs.rmSync(dstRoot, { recursive: true, force: true });
  }
});

test('ensureStorageInitialized upgrades existing legacy slowniki.json once without guessing ambiguous SN descriptions', () => {
  const tmp = makeTempDir('enco-dict-mig-');
  try {
    const paths = resolveStoragePaths({ cwd: tmp, env: {} });
    fs.mkdirSync(paths.databasesDir, { recursive: true });
    fs.writeFileSync(
      paths.constantsFile,
      JSON.stringify({
        typy_stacji: ['NZ', 'BEK'],
        wyposazenie_pol_sn: [
          'rozłącznik z uziemnikiem i bezpiecznikami, napęd ręczny',
          'rozłącznik z uziemnikiem, napęd silnikowy 24 V DC, wskaźniki CPZ-4s',
          'odłącznik z uziemnikiem, przekładniki napięciowe, bezpieczniki',
          'Niejednoznaczny opis własny użytkownika',
        ],
      })
    );

    ensureStorageInitialized(paths);
    const upgraded = readConstants(paths);

    assert.deepEqual(upgraded.typy_stacji, ['NZ', 'BEK']);
    assert.deepEqual(upgraded.wyposazenie_pol_sn_transformatorowe, [
      'rozłącznik z uziemnikiem i bezpiecznikami, napęd ręczny',
    ]);
    assert.deepEqual(upgraded.wyposazenie_pol_sn_liniowe, [
      'rozłącznik z uziemnikiem, napęd silnikowy 24 V DC, wskaźniki CPZ-4s',
    ]);
    assert.deepEqual(upgraded.wyposazenie_pol_sn_pomiarowe, [
      'odłącznik z uziemnikiem, przekładniki napięciowe, bezpieczniki',
    ]);
    assert.deepEqual(upgraded.wyposazenie_pol_sn, ['Niejednoznaczny opis własny użytkownika']);

    // Verify upgraded JSON was written to disk so subsequent restarts preserve manual edits
    const rawOnDisk = JSON.parse(fs.readFileSync(paths.constantsFile, 'utf-8'));
    assert.ok(Array.isArray(rawOnDisk.wyposazenie_pol_sn_transformatorowe));
    assert.ok(Array.isArray(rawOnDisk.wyposazenie_pol_sn_liniowe));
    assert.ok(Array.isArray(rawOnDisk.wyposazenie_pol_sn_pomiarowe));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
