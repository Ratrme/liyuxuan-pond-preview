/*
 * Read-only browser shim for the standalone GitHub Pages preview.
 * It keeps the original redesign code untouched in spirit, but serves its
 * single data endpoint from a local snapshot and refuses all write calls.
 */
(function () {
  'use strict';

  var SITE_BASE = '/liyuxuan-pond-preview/';
  var SNAPSHOT_PATH = SITE_BASE + 'preview-data/cosmos-star-liyuxuan.json';
  var nativeFetch = window.fetch.bind(window);
  var snapshotPromise = null;

  function jsonResponse(payload, status) {
    return new Response(JSON.stringify(payload), {
      status: status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    });
  }

  function getSnapshotResponse() {
    if (!snapshotPromise) {
      snapshotPromise = nativeFetch(SNAPSHOT_PATH, { cache: 'no-store' })
        .then(function (response) {
          if (!response.ok) throw new Error('Preview snapshot unavailable: HTTP ' + response.status);
          return response.arrayBuffer();
        });
    }
    return snapshotPromise.then(function (buffer) {
      return new Response(buffer.slice(0), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Preview-Snapshot': 'read-only'
        }
      });
    });
  }

  window.fetch = function (input, init) {
    var requestUrl;
    try {
      var raw = typeof input === 'string' ? input : (input && input.url) || String(input);
      requestUrl = new URL(raw, window.location.href);
    } catch (error) {
      return nativeFetch(input, init);
    }

    if (requestUrl.origin !== window.location.origin) return nativeFetch(input, init);
    var apiAt = requestUrl.pathname.indexOf('/api/');
    if (apiAt < 0) return nativeFetch(input, init);

    var apiPath = requestUrl.pathname.slice(apiAt);
    var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();

    if (method === 'GET' && apiPath === '/api/cosmos/star/liyuxuan') {
      return getSnapshotResponse().catch(function (error) {
        return jsonResponse({
          error: '预览数据快照加载失败，请刷新页面重试。',
          detail: String(error && error.message || error)
        }, 503);
      });
    }

    if (apiPath === '/api/admin/me') {
      return Promise.resolve(jsonResponse({ error: '静态预览不提供管理员登录。' }, 401));
    }

    if (method !== 'GET' && method !== 'HEAD') {
      return Promise.resolve(jsonResponse({
        ok: false,
        error: '当前是只读静态预览，点赞、投稿、上传与下载计数不会提交到线上。'
      }, 403));
    }

    return Promise.resolve(jsonResponse({ error: '静态预览不提供该接口。' }, 404));
  };
})();
