(function () {
  'use strict';
  var notice = document.getElementById('lyPreviewNotice');
  var close = document.getElementById('lyPreviewNoticeClose');
  if (notice && close) close.addEventListener('click', function () { notice.remove(); });
})();
