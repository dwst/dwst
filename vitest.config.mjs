/*

  Authors: Toni Ruottu, Finland 2010-2026

  This file is part of Dark WebSocket Terminal.

  CC0 1.0 Universal, http://creativecommons.org/publicdomain/zero/1.0/

  To the extent possible under law, Dark WebSocket Terminal developers have waived all
  copyright and related or neighboring rights to Dark WebSocket Terminal.

*/

// Tests live next to the code they test, in test/ directories. Kept apart
// from vite.config.mjs, whose root and plugins are for the app build.

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['dwst/**/test/*.js', 'tools/**/test/*.mjs'],
  },
});
