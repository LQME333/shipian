// Interface text in every language, and the choice between them.
// Errors travel through the extension as { key, values } and become words only when shown.

const zh = {
  auto: '自动', language: '语言',
  loading: '正在读取视频', part: '选集', quality: '清晰度', sound: '声音', plain: '普通', lossless: 'Hi-Res 无损',
  soundOnly: '只要声音', readingQuality: '正在读取清晰度',
  download: '下载 {name}', downloadSound: '下载声音', about: '约 {size}', inList: '已在下载列表里', all: '{n} 集全部下载',
  needPremium: '{name}需要大会员。', needSignIn: '在 B 站登录后，能选 {name}。', and: '和',
  hiresSound: 'Hi-Res 声音', hiresNeedsAccount: 'Hi-Res 声音需要登录大会员账号。',
  list: '下载列表', empty: '下载的视频会列在这里。', clear: '清空已完成', show: '打开位置', retry: '重试', cancel: '取消下载', remove: '从列表移除',
  waiting: '等前面的下载完', offline: '网络断开了，连上后自动继续', combining: '正在合并画面和声音', saving: '正在保存',
  connecting: '正在连接', saved: '已保存，{size}', gone: '文件已经被移走或删除',
  perSecond: '{size}/秒', secondsLeft: '剩 {n} 秒', minutesLeft: '剩 {n} 分钟', hoursLeft: '剩 {n} 小时',
  fps: '{n}帧', highBitrate: '高码率', soundLabel: '声音',
  noVideo: '这一页没有能下载的视频', noVideoHelp: '在 B 站打开一个视频，再点开拾片。', goToBili: '去 B 站',
  cannotRead: '读不到这个视频', readAgain: '重新读取',
  errUnknown: '出了点意外，再试一次。', errStart: '下载没能开始，点重试再来一次。', errCrash: '下载时出了意外，点重试再来一次。',
  errClosed: '浏览器中途关闭了，点重试重新下载。', errSave: '文件没能保存，检查 Chrome 的下载设置再重试。',
  errSaveCancelled: '保存被取消了。', errWrite: '文件没能写入磁盘，看看空间够不够再重试。', errSpace: '磁盘空间不够，清理一些再重试。',
  errPreview: '你的账号只能看试看片段，下载不了完整视频。', errNoPicture: '没有找到能下载的画面。', errNoSound: '这个视频没有声音。',
  errRefused: 'B 站拒绝了下载，过几分钟再重试。', errChanged: '视频地址变了，点重试重新下载。',
  errIncomplete: '文件没有下载完整，点重试再来一次。', errUnstable: '网络一直不稳定，点重试再来一次。',
  errFormat: '这个视频的格式还不支持。', errOldFormat: '这个视频用的是老格式，暂时存不了。', errNothing: '没有找到能下载的视频。',
  errNetwork: '连不上 B 站，检查一下网络再试。', errBlocked: 'B 站暂时拦下了请求。刷新视频页，等一两分钟再试。',
  errStatus: 'B 站返回了错误 {status}，稍后再试。', errUnreadable: 'B 站返回的内容读不懂，稍后再试。',
  errVerify: 'B 站要求验证。在视频页刷新并完成验证，再试一次。', errMissing: '这个视频不存在，或者已经删除。',
  errNoAccess: '你的账号没有权限看这个视频。', errRegion: '你所在的地区看不了这个视频。', errHidden: '这个视频已经被隐藏。',
  errReview: '这个视频还在审核。', errPrivate: '这个视频只有 UP 主自己能看。', errMembers: '这是充电专属视频，充电后才能下载。',
  errBili: 'B 站提示：{text}',
};

const en = {
  auto: 'Automatic', language: 'Language',
  loading: 'Reading the video', part: 'Part', quality: 'Quality', sound: 'Sound', plain: 'Standard', lossless: 'Hi-Res lossless',
  soundOnly: 'Sound only', readingQuality: 'Reading qualities',
  download: 'Download {name}', downloadSound: 'Download sound', about: 'about {size}', inList: 'Already in your downloads', all: 'Download all {n} parts',
  needPremium: '{name} needs a Bilibili premium account.', needSignIn: 'Sign in to Bilibili to get {name}.', and: ' and ',
  hiresSound: 'Hi-Res sound', hiresNeedsAccount: 'Hi-Res sound needs a Bilibili premium account.',
  list: 'Downloads', empty: 'Your downloads will be listed here.', clear: 'Clear finished', show: 'Show file', retry: 'Retry', cancel: 'Cancel download', remove: 'Remove from list',
  waiting: 'Waiting its turn', offline: 'No connection. Continues when it returns', combining: 'Joining picture and sound', saving: 'Saving',
  connecting: 'Connecting', saved: 'Saved, {size}', gone: 'The file was moved or deleted',
  perSecond: '{size}/s', secondsLeft: '{n} s left', minutesLeft: '{n} min left', hoursLeft: '{n} h left',
  fps: '{n} fps', highBitrate: 'high bitrate', soundLabel: 'Sound',
  noVideo: 'No video to download here', noVideoHelp: 'Open a video on Bilibili, then open this again.', goToBili: 'Go to Bilibili',
  cannotRead: 'Could not read this video', readAgain: 'Read again',
  errUnknown: 'Something went wrong. Try again.', errStart: 'The download could not start. Retry it.', errCrash: 'The download stopped unexpectedly. Retry it.',
  errClosed: 'The browser was closed. Retry to download again.', errSave: 'The file could not be saved. Check Chrome’s download settings, then retry.',
  errSaveCancelled: 'Saving was cancelled.', errWrite: 'The file could not be written. Check your free space, then retry.', errSpace: 'Not enough disk space. Free some, then retry.',
  errPreview: 'Your account can only watch a preview, so the full video cannot be downloaded.', errNoPicture: 'No picture to download was found.', errNoSound: 'This video has no sound.',
  errRefused: 'Bilibili refused the download. Retry in a few minutes.', errChanged: 'The video’s address changed. Retry to download again.',
  errIncomplete: 'The file did not download completely. Retry it.', errUnstable: 'The connection kept dropping. Retry it.',
  errFormat: 'This video’s format is not supported yet.', errOldFormat: 'This video uses an old format that cannot be saved.', errNothing: 'No video to download was found.',
  errNetwork: 'Could not reach Bilibili. Check your connection and try again.', errBlocked: 'Bilibili blocked the request for now. Reload the video page and try again in a minute or two.',
  errStatus: 'Bilibili returned error {status}. Try again later.', errUnreadable: 'Bilibili’s answer could not be read. Try again later.',
  errVerify: 'Bilibili wants to verify you. Reload the video page, complete the check, then try again.', errMissing: 'This video does not exist or was deleted.',
  errNoAccess: 'Your account cannot watch this video.', errRegion: 'This video is not available in your region.', errHidden: 'This video has been hidden.',
  errReview: 'This video is still under review.', errPrivate: 'Only the uploader can watch this video.', errMembers: 'This video is only for the uploader’s paying supporters.',
  errBili: 'Bilibili says: {text}',
};

const es = {
  auto: 'Automático', language: 'Idioma',
  loading: 'Leyendo el vídeo', part: 'Parte', quality: 'Calidad', sound: 'Sonido', plain: 'Normal', lossless: 'Hi-Res sin pérdida',
  soundOnly: 'Solo sonido', readingQuality: 'Leyendo calidades',
  download: 'Descargar {name}', downloadSound: 'Descargar sonido', about: 'unos {size}', inList: 'Ya está en tus descargas', all: 'Descargar las {n} partes',
  needPremium: '{name}: necesitas una cuenta prémium de Bilibili.', needSignIn: 'Inicia sesión en Bilibili para elegir {name}.', and: ' y ',
  hiresSound: 'Sonido Hi-Res', hiresNeedsAccount: 'El sonido Hi-Res necesita una cuenta prémium de Bilibili.',
  list: 'Descargas', empty: 'Aquí aparecerán tus descargas.', clear: 'Quitar terminadas', show: 'Ver archivo', retry: 'Reintentar', cancel: 'Cancelar descarga', remove: 'Quitar de la lista',
  waiting: 'Esperando su turno', offline: 'Sin conexión. Seguirá cuando vuelva', combining: 'Uniendo imagen y sonido', saving: 'Guardando',
  connecting: 'Conectando', saved: 'Guardado, {size}', gone: 'El archivo se movió o se borró',
  perSecond: '{size}/s', secondsLeft: 'quedan {n} s', minutesLeft: 'quedan {n} min', hoursLeft: 'quedan {n} h',
  fps: '{n} fps', highBitrate: 'alta tasa', soundLabel: 'Sonido',
  noVideo: 'Aquí no hay ningún vídeo', noVideoHelp: 'Abre un vídeo en Bilibili y vuelve a abrir esto.', goToBili: 'Ir a Bilibili',
  cannotRead: 'No se pudo leer el vídeo', readAgain: 'Leer de nuevo',
  errUnknown: 'Algo ha fallado. Inténtalo de nuevo.', errStart: 'La descarga no pudo empezar. Reinténtala.', errCrash: 'La descarga se paró de forma inesperada. Reinténtala.',
  errClosed: 'Se cerró el navegador. Reintenta para descargar de nuevo.', errSave: 'No se pudo guardar el archivo. Revisa los ajustes de descarga de Chrome y reintenta.',
  errSaveCancelled: 'Se canceló el guardado.', errWrite: 'No se pudo escribir el archivo. Revisa el espacio libre y reintenta.', errSpace: 'No hay espacio en el disco. Libera un poco y reintenta.',
  errPreview: 'Tu cuenta solo puede ver un avance, así que no se puede descargar el vídeo entero.', errNoPicture: 'No se encontró imagen para descargar.', errNoSound: 'Este vídeo no tiene sonido.',
  errRefused: 'Bilibili rechazó la descarga. Reintenta en unos minutos.', errChanged: 'La dirección del vídeo cambió. Reintenta para descargar de nuevo.',
  errIncomplete: 'El archivo no se descargó entero. Reinténtalo.', errUnstable: 'La conexión se cortó varias veces. Reintenta.',
  errFormat: 'El formato de este vídeo aún no es compatible.', errOldFormat: 'Este vídeo usa un formato antiguo que no se puede guardar.', errNothing: 'No se encontró ningún vídeo para descargar.',
  errNetwork: 'No se pudo conectar con Bilibili. Revisa la conexión e inténtalo de nuevo.', errBlocked: 'Bilibili ha bloqueado la petición por ahora. Recarga la página del vídeo y prueba en un par de minutos.',
  errStatus: 'Bilibili devolvió el error {status}. Prueba más tarde.', errUnreadable: 'No se entiende la respuesta de Bilibili. Prueba más tarde.',
  errVerify: 'Bilibili pide una verificación. Recarga la página del vídeo, complétala e inténtalo de nuevo.', errMissing: 'Este vídeo no existe o se ha borrado.',
  errNoAccess: 'Tu cuenta no puede ver este vídeo.', errRegion: 'Este vídeo no está disponible en tu región.', errHidden: 'Este vídeo está oculto.',
  errReview: 'Este vídeo aún está en revisión.', errPrivate: 'Solo el autor puede ver este vídeo.', errMembers: 'Este vídeo es solo para quienes pagan al autor.',
  errBili: 'Bilibili dice: {text}',
};

export const LANGUAGES = { zh, en, es };
export const LANGUAGE_NAMES = { zh: '中文', en: 'English', es: 'Español' };

/** Uses the person's own choice, else the browser's language, else English. */
export function pickLanguage(setting, browserLanguage = '') {
  if (LANGUAGES[setting]) return setting;
  const base = browserLanguage.toLowerCase().split('-')[0];
  return LANGUAGES[base] ? base : 'en';
}

let current = 'en';

export function setLanguage(language) {
  current = language;
}

/** Reads the setting. Chrome does not tell extensions the system language, only its own. */
export async function loadLanguage() {
  const { language } = await chrome.storage.local.get({ language: 'auto' });
  setLanguage(pickLanguage(language, chrome.i18n.getUILanguage()));
  return { setting: language, language: current };
}

export function t(key, values = {}) {
  const text = LANGUAGES[current][key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
}
