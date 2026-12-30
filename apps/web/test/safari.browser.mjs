// Apple's native WebDriver, with the portfolio and Journal on separate ports.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const portfolio = 'http://127.0.0.1:4173/#orbital';
const journal = 'http://127.0.0.1:4174/';
const planet = `a[data-planet="neptune"][href="${journal}"]`;
const home = `nav a[href="${portfolio}"]`;

async function request(path, data) {
  const response = await fetch('http://127.0.0.1:4444/session' + path, {
    method: data ? 'POST' : 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(45000),
  });
  if (response.status === 204) return;
  const { value } = await response.json();
  if (!response.ok) throw new Error(`${path}: ${value.error}: ${value.message}`);
  return value;
}

test('Safari opens the Journal from Neptune and the black hole, and returns to Orbital', async t => {
  const { sessionId, capabilities } = await request('', { capabilities: { alwaysMatch: { browserName: 'safari' } } });
  const command = (path, data) => request('/' + sessionId + path, data);
  t.after(() => command(''));
  assert.equal(capabilities.browserName.toLowerCase(), 'safari');
  t.diagnostic(`Safari ${capabilities.browserVersion}`);

  async function click(selector) {
    const element = await command('/element', { using: 'css selector', value: selector });
    await command(`/element/${element['element-6066-11e4-a52e-4f735466cecf']}/click`, {});
  }

  // Safari can isolate frame storage. Either way the destination must be usable.
  async function arrive(url, selector) {
    const deadline = Date.now() + 12000;
    let state, animation;
    do {
      state = await command('/execute/sync', {
        args: [selector],
        script: `
          const control = document.querySelector(arguments[0]);
          const orbit = document.querySelector('#orbital');
          const overlay = document.querySelector('#signature, #reprise, #wormhole');
          const active = document.querySelector('html[data-signature], html[data-reprise], html[data-wormhole]');
          return {
            url: location.href, overlay: overlay?.id,
            ready: document.readyState === 'complete' && !overlay && !active &&
              !!control?.offsetWidth && getComputedStyle(control).visibility === 'visible' &&
              (!orbit || (Math.abs(orbit.getBoundingClientRect().top) < 2 &&
                !!orbit.querySelector('#stage[data-core-rendered]')))
          };`,
      });
      if (state.url === url) {
        animation ||= state.overlay;
        if (state.ready) {
          t.diagnostic(`${url} ready. Observed ${animation || 'no overlay'}.`);
          return;
        }
      }
      await delay(80);
    } while (Date.now() < deadline);
    assert.fail(`Expected ${selector} on ${url} without a transition cover. Got ${JSON.stringify(state)}`);
  }

  await command('/url', { url: portfolio });
  await arrive(portfolio, planet);
  await click(planet);
  await arrive(journal, home);
  await click(home);
  await arrive(portfolio, '#black-hole-trigger');
  await command('/execute/sync', {
    args: [journal],
    script: "document.querySelector('#stage').dataset.destinations = JSON.stringify([arguments[0]])",
  });
  await click('#black-hole-trigger');
  await arrive(journal, home);
});
