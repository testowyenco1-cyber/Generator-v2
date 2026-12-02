/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

interface EncoLogoProps {
  className?: string;
  style?: React.CSSProperties;
}

const ENCO_LOGO_SRC = '/assets/aistudio/Enco_logo-200_ffb4e042.png';

export default function EncoLogo({ className = 'h-9', style }: EncoLogoProps) {
  return (
    <img
      src={ENCO_LOGO_SRC}
      alt="ENCO Logo"
      className={`${className} object-contain transition-all`}
      style={style}
    />
  );
}
