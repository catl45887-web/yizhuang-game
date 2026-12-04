// 标题字 Zhaohua：本地 woff 运行时注入，失败则落回系统宋体栈，不阻塞首屏。
import {assetUrl} from './assets';

export async function loadTitleFont(): Promise<boolean> {
  try {
    const face = new FontFace('Zhaohua', `url(${assetUrl('font/title.woff')}) format('woff')`, {
      weight: '400',
      display: 'swap',
    });
    await face.load();
    document.fonts.add(face);
    return true;
  } catch {
    return false;
  }
}