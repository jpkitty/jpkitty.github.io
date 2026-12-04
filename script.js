(function () {
  var copyBtn = document.getElementById('copy-email');
  var toast = document.getElementById('copy-toast');
  if (!copyBtn) return;

  var timer = null;
  copyBtn.addEventListener('click', function () {
    var email = copyBtn.getAttribute('data-email');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(email).then(function () {
        copyBtn.classList.add('copied');
        if (toast) toast.classList.add('visible');
        clearTimeout(timer);
        timer = setTimeout(function () {
          copyBtn.classList.remove('copied');
          if (toast) toast.classList.remove('visible');
        }, 1800);
      });
    } else {
      window.location.href = 'mailto:' + email;
    }
  });
})();
