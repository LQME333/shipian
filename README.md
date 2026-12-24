# 拾片

[English](#english) | [Español](#español)

把正在看的 B 站视频存成 MP4。下载和合并都在浏览器里完成，不用装别的软件，Windows 和 Mac 通用。

## 安装

1. 在 [Releases](../../releases/latest) 下载 `shipian` 开头的 zip，解压，把 `shipian` 文件夹放到一个不会删掉的地方，比如“文稿”。插件装好后，这个文件夹要一直留着。
2. 在 Chrome 地址栏输入 `chrome://extensions` 并回车。Edge 用 `edge://extensions`。
3. 打开“开发者模式”，以后也要一直开着，关掉后插件会停用。
4. 点“加载已解压的扩展程序”，选 `shipian` 文件夹。
5. 点地址栏右边的拼图图标，把“拾片”固定出来。

需要 Chrome 或 Edge 124 以上。装之前就开着的 B 站页面，要刷新一次才会出现按钮。

## 使用

打开一个视频，点页面左边的黄色小按钮，或者点工具栏上的图标，选清晰度，再点下载。文件存在浏览器默认的下载文件夹。

- 下载开始后可以关掉视频页，但不要退出浏览器。
- 下载时会占用大约两倍于成品的磁盘空间，完成后自动清理。
- 能选的清晰度和你的账号在网页上能看的一样，登录后通常能选 1080P。
- 选“只要声音”会存成 M4A。
- 视频带 Hi-Res 声音、账号也是大会员时，会多出“声音”一栏。Hi-Res 只存声音时是 FLAC 文件。个别播放器放不出视频里的无损声音，换 VLC 就行。
- 下载列表和文件名都会标出实际存下来的清晰度。
- 界面有中文、英语和西班牙语，自动跟随 Chrome 的语言，也可以在弹窗右下角自己选。Chrome 不让插件读取系统语言。

## 下载不了的内容

- 番剧、电影、课程和直播
- 账号没有权限看的视频，比如没充电的充电专属视频
- HDR、杜比视界和杜比全景声，会改用普通的画质和声音

## 更新

用新文件覆盖旧的 `shipian` 文件夹，再到 `chrome://extensions` 点一下“拾片”上的刷新按钮。

## 隐私

插件只访问 B 站和它的视频服务器，不收集数据，也不连接别的网站。登录状态只由浏览器发给 B 站。

下载的视频请只留给自己看。很多 UP 主注明了禁止转载，重新上传前要先得到作者同意。

## English

Shipian saves the Bilibili video you are watching as an MP4, on Windows and Mac, with nothing else to install.

1. Download the zip starting with `shipian` from [Releases](../../releases/latest), unzip it and move the `shipian` folder somewhere permanent. Keep it there.
2. Open `chrome://extensions` (or `edge://extensions`) and turn on Developer mode. Leave it on.
3. Click “Load unpacked” and choose the `shipian` folder.
4. Reload any Bilibili page that was already open, then click the yellow button on the left.

You can close the video page during a download, but not the browser. Keep the videos for yourself: many authors do not allow reposting.

Copyright (C) 2026 LQME333. Licensed under [GPL 3.0](LICENSE) with [attribution terms](NOTICE.md): if you publish a modified version, share its source, credit LQME333 and link to the [original project](https://github.com/LQME333/shipian).

## Español

Shipian guarda en MP4 el vídeo de Bilibili que estás viendo, en Windows y Mac, sin instalar nada más.

1. Descarga de [Releases](../../releases/latest) el zip que empieza por `shipian`, descomprímelo y mueve la carpeta `shipian` a un sitio fijo. No la borres.
2. Abre `chrome://extensions` (o `edge://extensions`) y activa el Modo de desarrollador. Déjalo activado.
3. Pulsa «Cargar descomprimida» y elige la carpeta `shipian`.
4. Recarga las páginas de Bilibili que ya tenías abiertas y pulsa el botón amarillo de la izquierda.

Puedes cerrar la página del vídeo durante la descarga, pero no el navegador. Guarda los vídeos solo para ti: muchos autores no permiten volver a publicarlos.

Copyright (C) 2026 LQME333. Licencia [GPL 3.0](LICENSE) con [condiciones de atribución](NOTICE.md): si publicas una versión modificada, comparte su código, menciona a LQME333 y enlaza el [proyecto original](https://github.com/LQME333/shipian).

## 开发

没有构建步骤，改完代码在扩展页点刷新就行。测试：`node --test test/lib.test.js`。

`vendor/mediabunny.min.mjs` 是 [Mediabunny](https://mediabunny.dev) 1.66.8，使用 MPL-2.0 许可，未经修改。

## 协议

Copyright (C) 2026 LQME333，以 [GPL 3.0](LICENSE) 发布，并附加[署名条款](NOTICE.md)。

欢迎使用、修改和分享。发布修改版时，请公开源代码，保留作者署名和[原项目链接](https://github.com/LQME333/shipian)，不要说成是自己原创的。
