/*

  Authors: Toni Ruottu, Finland 2010-2026

  This file is part of Dark WebSocket Terminal.

  CC0 1.0 Universal, http://creativecommons.org/publicdomain/zero/1.0/

  To the extent possible under law, Dark WebSocket Terminal developers have waived all
  copyright and related or neighboring rights to Dark WebSocket Terminal.

*/

// Vite runs these on dwst/styles/dwst.css after resolving its @imports
// itself. They make standard CSS more compatible for the browserslist
// targets, and strip the KSS documentation comments from the build.

import autoprefixer from 'autoprefixer';
import colorHexAlpha from 'postcss-color-hex-alpha';
import discardComments from 'postcss-discard-comments';

export default {
  plugins: [colorHexAlpha(), autoprefixer(), discardComments()],
};
