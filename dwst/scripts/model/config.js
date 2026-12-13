// VERSION is defined only in production builds. The dev server and the
// unbuilt source run without one, and without a service worker.
const isBuild = typeof VERSION !== 'undefined';

const appVersion = (() => {
  if (isBuild) {
    return VERSION;
  }
  return 'unknown-version';
})();

export default {
  appVersion,
  isBuild,
  echoServer: 'wss://echo.websocket.org/',
};
