const demoStatus = document.getElementById('status');
const openApp = document.getElementById('open-app');

async function showDemoLink() {
  try {
    const response = await fetch('./demo.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Cannot load demo settings');
    const { url } = await response.json();
    if (url === './phan3/') {
      openApp.href = url;
      demoStatus.textContent = 'Bản xem Phần 3 sử dụng dữ liệu mẫu chỉ đọc.';
    } else if (typeof url === 'string' && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/?$/i.test(url)) {
      openApp.href = url;
      demoStatus.textContent = 'Ứng dụng mở trong buổi demo.';
    } else {
      throw new Error('Invalid demo URL');
    }
    openApp.hidden = false;
  } catch {
    demoStatus.textContent = 'Chưa tải được đường dẫn demo. Hãy tải lại trang.';
  }
}

showDemoLink();
