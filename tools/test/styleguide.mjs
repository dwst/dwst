/*

  Authors: Toni Ruottu, Finland 2010-2026

  This file is part of Dark WebSocket Terminal.

  CC0 1.0 Universal, http://creativecommons.org/publicdomain/zero/1.0/

  To the extent possible under law, Dark WebSocket Terminal developers have waived all
  copyright and related or neighboring rights to Dark WebSocket Terminal.

*/

import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  buildStyleguide,
  contentSecurityPolicy,
  parseSections,
  renderOverview,
  renderStyleguide,
} from '../styleguide.mjs';

const directionCss = `
/**
  License header without a Styleguide line.
*/

/*
Direction

The communication direction indicator
tells what caused a message.

Second paragraph.

--sent - sent message indicator
--received - received message indicator

markup:
<div class="dwst-base">
  <span class="dwst-direction dwst-direction{$modifiers}">direction</span>
</div>

Styleguide 2.3
*/

.dwst-direction {
  color: red;
}
`;

const groupCss = `
/*
Components

Styleguide 2
*/

/*
Layout

markup:
<div class="dwst-layout"></div>

Styleguide 2.10
*/

/*
Time

markup:
<span class="dwst-time">12:00</span>

Styleguide 2.9
*/
`;

describe('style guide', () => {
  describe('parseSections function', () => {
    it('should parse a documentation block', () => {
      const [section] = parseSections([directionCss]);
      expect(section).to.deep.equal({
        reference: '2.3',
        title: 'Direction',
        description: [
          'The communication direction indicator tells what caused a message.',
          'Second paragraph.',
        ],
        modifiers: [
          { name: '--sent', description: 'sent message indicator' },
          { name: '--received', description: 'received message indicator' },
        ],
        markup:
          '<div class="dwst-base">\n  <span class="dwst-direction dwst-direction{$modifiers}">direction</span>\n</div>',
      });
    });
    it('should ignore comments without a Styleguide line', () => {
      expect(parseSections([directionCss])).to.have.length(1);
    });
    it('should leave markup null when a block has none', () => {
      const [group] = parseSections([groupCss]);
      expect(group.title).to.equal('Components');
      expect(group.markup).to.equal(null);
    });
    it('should order sections by reference numerically', () => {
      const references = parseSections([groupCss, directionCss]).map(
        (section) => section.reference,
      );
      expect(references).to.deep.equal(['2', '2.3', '2.9', '2.10']);
    });
  });
  describe('renderOverview function', () => {
    it('should render paragraphs and links', () => {
      const html = renderOverview(
        'We use [BEM naming]( http://getbem.com/naming/ )\nfor class names.\n\nSecond.',
      );
      expect(html).to.equal(
        '<p>We use <a href="http://getbem.com/naming/">BEM naming</a> for class names.</p>\n<p>Second.</p>',
      );
    });
    it('should escape HTML', () => {
      expect(renderOverview('a <b> & "c"')).to.equal(
        '<p>a &lt;b&gt; &amp; &quot;c&quot;</p>',
      );
    });
  });
  describe('renderStyleguide function', () => {
    const page = renderStyleguide({
      sections: parseSections([groupCss, directionCss]),
      overview: 'Overview.',
      assetBase: '/2.6.6/',
      policy: contentSecurityPolicy,
    });
    it('should declare the given content security policy', () => {
      expect(page).to.include(
        `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy.replaceAll("'", '&#39;')}" />`,
      );
    });
    it('should not contain scripts', () => {
      expect(page).not.to.include('<script');
    });
    it('should link the stylesheet and icon under the asset base', () => {
      expect(page).to.include(
        '<link rel="stylesheet" href="/2.6.6/styles/dwst.css" />',
      );
      expect(page).to.include(
        '<link rel="icon" type="image/x-icon" href="/2.6.6/styleguide/favicon.ico" />',
      );
    });
    it('should render one example per modifier', () => {
      expect(page).to.include('class="dwst-direction dwst-direction--sent"');
      expect(page).to.include(
        'class="dwst-direction dwst-direction--received"',
      );
    });
    it('should render a plain example without modifiers', () => {
      expect(page).to.include(
        '<div class="sg-example"><div class="dwst-layout"></div></div>',
      );
    });
    it('should show the markup template as escaped code', () => {
      expect(page).to.include(
        '&lt;span class=&quot;dwst-direction dwst-direction{$modifiers}&quot;&gt;',
      );
    });
    it('should link every section from the index', () => {
      expect(page).to.include('<a href="#section-2.10">2.10 Layout</a>');
      expect(page).to.include('<section id="section-2.10">');
    });
  });
  describe('buildStyleguide function', () => {
    it('should render every section of the real style sources', () => {
      const stylesDir = path.resolve(import.meta.dirname, '../../dwst/styles');
      const page = buildStyleguide(stylesDir, '/', contentSecurityPolicy);
      expect(page.match(/<section /gu)).to.have.length(23);
      expect(page.indexOf('id="section-2.9"')).to.be.below(
        page.indexOf('id="section-2.10"'),
      );
    });
  });
});
