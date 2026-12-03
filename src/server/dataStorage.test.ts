import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ensureStorageInitialized,
  exportFullBackup,
  getStorageInfo,
  readAuthorizers,
  readClients,
  readConstants,
  readOffers,
  readTemplates,
  resolveStoragePaths,
  restoreFullBackup,
  writeClients,
} from './dataStorage';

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
  assert.equal(def.offersFile, path.join(root, 'data', 'oferty', 'oferty.json'));
  assert.equal(def.templatesFile, path.join(root, 'data', 'oferty', 'szablony.json'));

  const custom = resolveStoragePaths({
    cwd: root,
    env: { ENCO_DATA_DIR: '/var/lib/enco-data', DATA_DIR: '/ignored' },
  });
  assert.equal(custom.envSource, 'ENCO_DATA_DIR');
  assert.equal(custom.dataDir, path.resolve('/var/lib/enco-data'));
  assert.equal(custom.clientsFile, path.join(path.resolve('/var/lib/enco-data'), 'bazy', 'klienci.json'));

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
    fs.writeFileSync(
      path.join(tmp, 'templates.json'),
      JSON.stringify({ default_global: { id: 'tpl1' } })
    );

    const paths = resolveStoragePaths({ cwd: tmp, env: {} });
    ensureStorageInitialized(paths);

    assert.equal(readClients(paths)[0].nazwa, 'Klient Legacy Sp. z o.o.');
    assert.equal(readAuthorizers(paths)[0].imie_nazwisko, 'Anna Kowalska');
    assert.deepEqual(readConstants(paths).typy_stacji, ['NZ-Test', 'BEK-Test']);
    assert.equal(readOffers(paths)[0].numer_oferty, '999/01/26');
    assert.ok(readTemplates(paths).default_global);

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
    assert.equal(info.files.length, 5);
    assert.equal(info.files.find((f) => f.key === 'clients')?.recordCount, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('exportFullBackup and restoreFullBackup perform full and partial restores safely', () => {
  const srcRoot = makeTempDir('enco-src-');
  const dstRoot = makeTempDir('enco-dst-');
  try {
    const srcPaths = resolveStoragePaths({ cwd: srcRoot, env: {} });
    ensureStorageInitialized(srcPaths);
    writeClients(srcPaths, [
      { id: 'c-bkp', nazwa: 'Alfa Energia', adres: 'ul. Testowa 1', miejscowosc_kod: '00-001', osoba_kontaktowa: '', telefon: '', email: '' },
    ]);
    const backup = exportFullBackup(srcPaths);
    assert.equal(backup.schemaVersion, 1);
    assert.equal(backup.clients[0].nazwa, 'Alfa Energia');

    const dstPaths = resolveStoragePaths({ cwd: dstRoot, env: {} });
    ensureStorageInitialized(dstPaths);
    fs.writeFileSync(
      dstPaths.offersFile,
      JSON.stringify([{ id: 'keep-offer', numer_oferty: '777/01/26' }])
    );

    const partial = restoreFullBackup(dstPaths, backup, { includeOffers: false });
    assert.ok(!partial.restoredKeys.includes('offers'));
    assert.equal(readClients(dstPaths)[0].nazwa, 'Alfa Energia');
    assert.equal(readOffers(dstPaths)[0].id, 'keep-offer');

    const full = restoreFullBackup(dstPaths, backup, { includeOffers: true });
    assert.ok(full.restoredKeys.includes('offers'));
    assert.equal(readOffers(dstPaths).length, backup.offers.length);
  } finally {
    fs.rmSync(srcRoot, { recursive: true, force: true });
    fs.rmSync(dstRoot, { recursive: true, force: true });
  }
});
