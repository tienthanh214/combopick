'use strict';
const GoigonInstall=(()=>{
  let promptEvent;
  const standalone=matchMedia('(display-mode: standalone)');
  const apple=/iPhone|iPad|iPod/i.test(navigator.userAgent)||
    (/Mac/i.test(navigator.platform)&&navigator.maxTouchPoints>1);
  const android=/Android/i.test(navigator.userAgent);
  function sync(){
    document.getElementById('installApp').hidden=!window.isSecureContext||location.protocol==='file:'||
      standalone.matches||navigator.standalone===true;
  }
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    promptEvent=event;
    sync();
  });
  window.addEventListener('appinstalled',()=>{promptEvent=undefined;sync()});
  standalone.addEventListener?.('change',sync);
  sync();
  if(window.isSecureContext&&location.protocol!=='file:'&&'serviceWorker' in navigator){
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{
      // The current page and price sync can still run if offline setup fails.
    });
  }
  async function request(){
    if(!promptEvent)return false;
    const prompt=promptEvent;
    promptEvent=undefined;
    try{await prompt.prompt();return true}
    catch{return false}
  }
  function instructions(){
    const ios='<p><strong>iPhone và iPad</strong> · Mở trang bằng Safari, nhấn <strong>Chia sẻ</strong>, chọn <strong>Thêm vào MH chính</strong> rồi nhấn <strong>Thêm</strong>. Nếu có tùy chọn <strong>Mở dưới dạng ứng dụng web</strong>, hãy bật.</p>';
    const chrome='<p><strong>Android</strong> · Mở trang bằng Chrome, nhấn <strong>⋮</strong> rồi chọn <strong>Cài đặt và tạo lối tắt</strong> hoặc <strong>Thêm vào màn hình chính</strong>, sau đó chọn <strong>Cài đặt</strong>.</p>';
    return (apple?ios:android?chrome:ios+chrome)+
      '<p>Mở ứng dụng khi có mạng một lần để tải các tệp cần thiết. Giỏ và giá đã tải được lưu trên thiết bị.</p>';
  }
  return {request,instructions};
})();
