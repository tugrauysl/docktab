/**
 * HTTP ve HTTPS ortamlarının tamamında güvenle çalışan pano kopyalama yardımcısı.
 * Sunucu IP adresi üzerinden (örn. http://194.146.36.192:3003) erişildiğinde
 * tarayıcılar navigator.clipboard API'sini kısıtladığı için otomatik fallback uygular.
 */
export async function copyToClipboard(text) {
  const safeText = text == null ? '' : String(text);

  // 1. Güvenli bağlamda modern Clipboard API dene
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(safeText);
      return true;
    } catch {
      // Fallback'e geç
    }
  }

  // 2. HTTP / güvensiz bağlam için klasik textarea + execCommand('copy') yöntemi
  try {
    const textArea = document.createElement('textarea');
    textArea.value = safeText;
    textArea.setAttribute('readonly', '');
    textArea.style.position = 'fixed';
    textArea.style.top = '0';
    textArea.style.left = '-9999px';
    textArea.style.opacity = '0';
    textArea.style.pointerEvents = 'none';

    document.body.appendChild(textArea);
    textArea.focus({ preventScroll: true });
    textArea.select();
    textArea.setSelectionRange(0, safeText.length);

    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    return Boolean(successful);
  } catch (err) {
    console.error('[Clipboard] Kopyalama başarısız:', err);
    return false;
  }
}

export default copyToClipboard;

