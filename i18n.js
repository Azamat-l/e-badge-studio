"use strict";

const BadgeI18n = (() => {
  const builtIn = ["ru", "en", "kk"];
  const names = {
    ar: "العربية", be: "Беларуская", de: "Deutsch", en: "English", es: "Español",
    fr: "Français", id: "Bahasa Indonesia", it: "Italiano", ja: "日本語",
    kk: "Қазақша", ko: "한국어", pl: "Polski", pt: "Português", ru: "Русский",
    tr: "Türkçe", uk: "Українська", vi: "Tiếng Việt", zh: "简体中文",
  };
  const languages = Object.keys(names).sort();
  const strings = {
    about: ["О программе","About","Бағдарлама туралы"],
    aboutContact: ["Контакты автора","Contact the developer","Автордың байланыс деректері"],
    aboutText: ["Подготовьте текст, документы, фото, видео и GIF для круглого экрана значка. Проверьте результат в предпросмотре и отправьте файлы по Bluetooth. Всё обрабатывается в вашем браузере.","Prepare text, documents, photos, videos and GIFs for the round badge display. Preview the result and send files via Bluetooth. All processing happens in your browser.","Белгішенің дөңгелек экранына мәтін, құжаттар, фотолар, бейнелер және GIF файлдарын дайындаңыз. Нәтижені алдын ала қарап, файлдарды Bluetooth арқылы жіберіңіз. Файлдар браузеріңізде өңделеді."],
    dragPhoto: ["Перетащите, чтобы изменить порядок", "Drag to reorder", "Ретін өзгерту үшін сүйреңіз"],
    caseColor: ["Цвет корпуса", "Case color", "Корпус түсі"],
    matchAccent: ["Акцент в цвет корпуса", "Match accent to badge", "Акцентті корпус түсімен сәйкестендіру"],
    accentColor: ["Акцент интерфейса", "Interface accent", "Интерфейс түсі"],
    stand: ["Подставка", "Stand", "Тұғыр"],
    otherColors: ["Другие оттенки для Nano", "More shades for Nano", "Nano үшін басқа реңктер"],
    green: ["Лайм", "Green", "Жасыл"],
    blue: ["Голубой", "Blue", "Көгілдір"],
    purple: ["Сиреневый", "Purple", "Күлгін"],
    orange: ["Оранжевый", "Orange", "Қызғылт сары"],
    silver: ["Серебро", "Silver", "Күміс"],
    pink: ["Розовый", "Pink", "Қызғылт"],
    yellow: ["Жёлтый", "Yellow", "Сары"],
    ivory: ["Молочный", "Off-White", "Ақшыл"],
    black: ["Чёрный", "Black", "Қара"],
    title: ["E-badge studio", "E-badge studio", "E-badge studio"],
    intro: ["Редактор экрана", "Display editor", "Экран редакторы"],
    description: ["Совместимо с электронными значками Beambox", "Compatible with Beambox electronic badges", "Beambox электронды белгішелерімен үйлесімді"],
    projectNote: ["E-badge studio — бесплатный независимый проект. Он не связан с производителем Beambox и не одобрен им. Все товарные знаки принадлежат их владельцам.", "E-badge studio is a free, independent project. It is not affiliated with or endorsed by the manufacturer of Beambox devices. All trademarks belong to their respective owners.", "E-badge studio — тегін әрі тәуелсіз жоба. Жобаның Beambox өндірушісіне қатысы жоқ және өндіруші оны мақұлдамаған. Барлық сауда белгілері өз иелеріне тиесілі."],
    language: ["Язык", "Language", "Тіл"],
    siteTheme: ["Тема сайта", "Site theme", "Сайт тақырыбы"],
    autoTheme: ["Как в системе", "System", "Жүйелік"],
    lightTheme: ["Светлая", "Light", "Ашық"],
    darkTheme: ["Тёмная", "Dark", "Қараңғы"],
    uploadType: ["Что загрузить", "Content type", "Контент түрі"],
    text: ["Текст", "Text", "Мәтін"],
    mediaTab: ["Фото, видео и GIF", "Photos, video & GIFs", "Фото, видео және GIF"],
    sourceText: ["Текст и документы", "Text and documents", "Мәтін және құжаттар"],
    dropFile: ["Перетащите документ", "Drop a document", "Құжатты сүйреп әкеліңіз"],
    documentHint: ["TXT, PDF, DOCX, Markdown", "TXT, PDF, DOCX, Markdown", "TXT, PDF, DOCX, Markdown"],
    selectFile: ["Выбрать файл", "Choose file", "Файл таңдау"],
    badgeText: ["Текст на экране", "Display text", "Экрандағы мәтін"],
    pasteText: ["Введите или вставьте текст", "Type or paste text", "Мәтінді теріңіз немесе қойыңыз"],
    formatting: ["Оформление", "Formatting", "Безендіру"],
    fontSize: ["Размер текста", "Text size", "Мәтін өлшемі"],
    badgeTheme: ["Цвет текста и фона", "Text and background colors", "Мәтін мен фон түсі"],
    lightText: ["Белый на чёрном", "White on black", "Қара фонда ақ"],
    darkText: ["Чёрный на белом", "Black on white", "Ақ фонда қара"],
    customColors: ["Свои цвета", "Custom colors", "Өз түстеріңіз"],
    textColor: ["Цвет текста", "Text color", "Мәтін түсі"],
    backgroundColor: ["Цвет фона", "Background color", "Фон түсі"],
    pageNumbers: ["Номера страниц", "Page numbers", "Бет нөмірлері"],
    mediaFiles: ["Медиафайлы", "Media files", "Медиафайлдар"],
    dropFiles: ["Перетащите файлы", "Drop files here", "Файлдарды сүйреп әкеліңіз"],
    selectFiles: ["Выбрать файлы", "Choose files", "Файлдарды таңдау"],
    files: ["Порядок файлов", "File order", "Файлдар реті"],
    moveUp: ["Передвинуть файл выше", "Move file up", "Файлды жоғары жылжыту"],
    moveDown: ["Передвинуть файл ниже", "Move file down", "Файлды төмен жылжыту"],
    removeFile: ["Убрать выбранный файл", "Remove selected file", "Таңдалған файлды алып тастау"],
    badgePlayback: ["Показ на значке", "Badge playback", "Белгішеде көрсету"],
    playbackMode: ["Режим", "Mode", "Режим"],
    separatePhotos: ["Отдельные фото", "Separate photos", "Жеке фотолар"],
    slideshow: ["Слайд-шоу", "Slideshow", "Слайд-шоу"],
    timePerPhoto: ["Длительность показа фото", "Photo duration", "Фотоны көрсету ұзақтығы"],
    seconds2: ["2 секунды", "2 seconds", "2 секунд"],
    seconds3: ["3 секунды", "3 seconds", "3 секунд"],
    seconds5: ["5 секунд", "5 seconds", "5 секунд"],
    seconds10: ["10 секунд", "10 seconds", "10 секунд"],
    fps: ["Кадров в секунду", "Frames per second", "Секундына кадр"],
    jpegQuality: ["Качество JPEG", "JPEG quality", "JPEG сапасы"],
    qualityHint: ["Чем ниже качество, тем меньше файл", "Lower quality reduces file size", "Сапа төмендеген сайын файл кішірейеді"],
    autoQuality: ["Автоподбор", "Auto quality", "Автоматты таңдау"],
    autoValue: ["Авто · {quality}", "Auto · {quality}", "Авто · {quality}"],
    compressedMediaPreview: ["Предпросмотр медиа после сжатия JPEG", "Media preview after JPEG compression", "JPEG сығуынан кейінгі медианы алдын ала қарау"],
    compressedPreviewError: ["Не удалось показать кадр после сжатия.", "Could not display the compressed frame.", "Сығылған кадрды көрсету мүмкін болмады."],
    preview: ["Предпросмотр", "Preview", "Алдын ала қарау"],
    modelMode: ["3D-предпросмотр", "3D preview", "3D көрініс"],
    expandModel: ["Развернуть 3D-модель", "Expand 3D model", "3D үлгіні ашу"],
    closeModel: ["Свернуть", "Close", "Жабу"],
    orbitHint: ["Потяните, чтобы вращать · Колесо или щипок для масштаба", "Drag to rotate · Scroll or pinch to zoom", "Бұру үшін сүйреңіз · Масштабты екі саусақпен не дөңгелекпен өзгертіңіз"],
    front: ["Спереди", "Front", "Алдынан"],
    back: ["Сзади", "Back", "Артынан"],
    zoomIn: ["Приблизить", "Zoom in", "Жақындату"],
    zoomOut: ["Отдалить", "Zoom out", "Алыстату"],
    modelError: ["3D недоступно. Закройте окно, чтобы вернуться к обычному просмотру.", "3D unavailable. Close to return to the flat preview.", "3D қолжетімсіз. Қалыпты көрініске оралу үшін терезені жабыңыз."],
    pagePreview: ["Предпросмотр страницы", "Page preview", "Бетті алдын ала қарау"],
    emptyLetters: ["Аа", "Aa", "Аа"],
    emptyText: ["Здесь появится текст", "Your text will appear here", "Мәтін осы жерде көрінеді"],
    emptyMedia: ["Здесь появится изображение", "Image preview", "Сурет осында көрсетіледі"],
    previousPage: ["Предыдущая страница", "Previous page", "Алдыңғы бет"],
    page: ["Страница", "Page", "Бет"],
    noPages: ["Нет страниц", "No pages", "Бет жоқ"],
    nextPage: ["Следующая страница", "Next page", "Келесі бет"],
    pagePosition: ["{index} из {total}", "{index} of {total}", "{index} / {total}"],
    pageDescription: ["Страница {index} из {total}. {text}", "Page {index} of {total}. {text}", "Бет {index} / {total}. {text}"],
    documentPageDescription: ["Страница документа {index} из {total}", "Document page {index} of {total}", "Құжат беті {index} / {total}"],
    pagesCount: [
      { one: "{n} страница", few: "{n} страницы", many: "{n} страниц", other: "{n} страницы" },
      { one: "{n} page", other: "{n} pages" },
      { other: "{n} бет" },
    ],
    play: ["Смотреть", "Play", "Ойнату"],
    pause: ["Пауза", "Pause", "Кідірту"],
    timeline: ["Таймлайн", "Timeline", "Уақыт шкаласы"],
    trimStart: ["Начало фрагмента", "Clip start", "Үзінді басы"],
    trimEnd: ["Конец фрагмента", "Clip end", "Үзінді соңы"],
    trimDuration: ["Выбрано {time}", "{time} selected", "{time} таңдалды"],
    timelineHint: ["Перетащите границы · до 10 с", "Drag the handles · up to 10 s", "Шекараларды сүйреңіз · 10 с дейін"],
    clipPosition: ["Позиция воспроизведения", "Playhead position", "Ойнату орны"],
    crop: ["Кадрирование", "Crop", "Кадрлау"],
    resetCrop: ["Сбросить кадр", "Reset crop", "Кадрды қалпына келтіру"],
    fit: ["Заполнение", "Fit", "Сыйдыру"],
    cover: ["Заполнить экран", "Fill the screen", "Экранды толтыру"],
    contain: ["Вписать в круг", "Fit inside the circle", "Дөңгелекке сыйдыру"],
    zoom: ["Масштаб", "Zoom", "Масштаб"],
    cropHint: ["Перетащите изображение в круге или используйте стрелки на клавиатуре", "Drag the image inside the circle or use the arrow keys", "Суретті шеңбер ішінде сүйреңіз немесе меңзер пернелерін қолданыңыз"],
    delivery: ["Сохранение и передача", "Download and transfer", "Сақтау және жіберу"],
    readyPages: ["Сохранение и отправка", "Save and send", "Сақтау және жіберу"],
    readyMedia: ["Отправка файлов", "Send files", "Файлдарды жіберу"],
    addText: ["Введите текст или выберите документ", "Enter text or choose a document", "Мәтін енгізіңіз немесе құжат таңдаңыз"],
    downloadJpeg: ["Скачать JPEG", "Download JPEG", "JPEG жүктеп алу"],
    downloadZip: ["Скачать ZIP с JPEG", "Download JPEG ZIP", "JPEG бар ZIP жүктеп алу"],
    downloadPhotos: ["Скачать фото", "Download photos", "Фото жүктеп алу"],
    sendPage: ["Отправить эту страницу", "Send this page", "Осы бетті жіберу"],
    sendAll: ["Отправить все", "Send all", "Бәрін жіберу"],
    sendBadge: ["Отправить на значок", "Send to badge", "Белгішеге жіберу"],
    resumeFrom: ["Продолжить с {index}", "Resume at page {index}", "{index}-беттен жалғастыру"],
    progress: ["Ход передачи", "Transfer progress", "Жіберу барысы"],
    connect: ["Подключить", "Connect", "Қосу"],
    disconnect: ["Отключить", "Disconnect", "Ажырату"],
    anotherBadge: ["Другой значок", "Change badge", "Басқа белгіше"],
    connecting: ["Подключение…", "Connecting…", "Қосылуда…"],
    badgeSelected: ["Выбран {name}", "{name} selected", "{name} таңдалды"],
    badgeNotConnected: ["Значок не подключён", "Badge not connected", "Белгіше қосылмаған"],
    textFormatting: ["Форматируем текст…", "Formatting text…", "Мәтін пішімделуде…"],
    pagesSummary: ["{pages} · отдельные JPEG 360 × 360", "{pages} · separate 360 × 360 JPEGs", "{pages} · жеке JPEG, 360 × 360"],
    textTooLong: ["Текст слишком большой. Разделите его на файлы до 256 КБ.", "The text is too large. Split it into files up to 256 KB each.", "Мәтін тым ұзын. Оны 256 КБ-тан аспайтын файлдарға бөліңіз."],
    plainTextExpected: ["Ожидается обычный текстовый файл.", "A plain text file is required.", "Қарапайым мәтіндік файл қажет."],
    tooManyPages: ["Получилось больше {limit} страниц. Уменьшите шрифт или разделите текст на файлы.", "The text fills more than {limit} pages. Reduce the font size or split the text into files.", "Мәтін {limit} беттен асты. Қаріпті кішірейтіңіз немесе мәтінді файлдарға бөліңіз."],
    chooseDocument: ["Выберите файл TXT, PDF, DOCX или Markdown.", "Choose a TXT, PDF, DOCX, or Markdown file.", "TXT, PDF, DOCX немесе Markdown файлын таңдаңыз."],
    useDocx: ["Сохраните документ Word в формате .docx и загрузите его снова.", "Save the Word document as .docx and upload it again.", "Word құжатын .docx форматында сақтап, қайта жүктеңіз."],
    txtTooLarge: ["Файл больше 256 КБ. Разделите его на несколько частей.", "The file exceeds 256 KB. Split it into smaller files.", "Файл 256 КБ-тан үлкен. Оны бірнеше бөлікке бөліңіз."],
    documentTooLarge: ["Документ больше 32 МБ. Разделите его на несколько файлов.", "The document exceeds 32 MB. Split it into smaller files.", "Құжат 32 МБ-тан үлкен. Оны бірнеше файлға бөліңіз."],
    wordContentTooLarge: ["Содержимое DOCX слишком большое. Разделите документ на части.", "The DOCX content is too large. Split the document into smaller files.", "DOCX мазмұны тым үлкен. Құжатты бірнеше бөлікке бөліңіз."],
    invalidTxt: ["Не удалось прочитать файл как текст.", "The file could not be read as text.", "Файл мәтін ретінде оқылмады."],
    invalidWord: ["Не удалось прочитать DOCX. Попробуйте сохранить документ заново в Word.", "Could not read the DOCX file. Try saving the document again in Word.", "DOCX файлы оқылмады. Құжатты Word бағдарламасында қайта сақтап көріңіз."],
    invalidPdf: ["Не удалось прочитать PDF. Проверьте, открывается ли он в программе для чтения PDF.", "Could not read the PDF. Check that it opens in a PDF reader.", "PDF файлы оқылмады. Оның PDF оқу бағдарламасында ашылатынын тексеріңіз."],
    pdfPassword: ["PDF защищён паролем. Загрузите копию, которая открывается без пароля.", "The PDF is password-protected. Upload a copy that opens without a password.", "PDF құпиясөзбен қорғалған. Құпиясөзсіз ашылатын көшірмесін жүктеңіз."],
    pdfPagesExceeded: ["В PDF больше {limit} страниц. Разделите его на части.", "The PDF has more than {limit} pages. Split it into smaller files.", "PDF файлында {limit} беттен көп. Оны бірнеше бөлікке бөліңіз."],
    documentReaderUnavailable: ["Не удалось загрузить модуль чтения. Проверьте, что папка vendor на месте.", "The document reader could not load. Check that the vendor folder is present.", "Құжат оқу модулі жүктелмеді. vendor қалтасының орнында екенін тексеріңіз."],
    readingDocument: ["Читаем файл…", "Reading file…", "Файл оқылуда…"],
    formattedDocumentReady: ["Оформление сохранено", "Formatting preserved", "Безендіру сақталды"],
    documentFormatHint: ["Документ разбит на крупные кадры для круглого экрана", "The document is split into enlarged frames for the round screen", "Құжат дөңгелек экранға арналған ірі кадрларға бөлінді"],
    markdownRoundHint: ["Строки уложены по ширине круга с сохранением форматирования текста", "Formatted text wraps to the width of the round screen", "Пішімделген мәтін жолдары дөңгелек экранның еніне қарай орналасады"],
    returnToText: ["Вернуться к тексту", "Return to text", "Мәтінге оралу"],
    addMarkdownImages: ["Добавить изображения", "Add images", "Суреттер қосу"],
    markdownImagesMissing: ["Не найдено изображений: {count}. Добавьте файлы, на которые ссылается Markdown.", "Missing images: {count}. Add the files referenced by Markdown.", "Табылмаған суреттер: {count}. Markdown сілтеме жасайтын файлдарды қосыңыз."],
    markdownImageFormat: ["Выберите изображения PNG, JPG, GIF, WebP или BMP.", "Choose PNG, JPG, GIF, WebP, or BMP images.", "PNG, JPG, GIF, WebP немесе BMP суреттерін таңдаңыз."],
    markdownImagesTooLarge: ["Общий размер изображений превышает 32 МБ.", "The images exceed 32 MB in total.", "Суреттердің жалпы көлемі 32 МБ-тан асады."],
    invalidMarkdown: ["Не удалось отобразить Markdown.", "Could not render the Markdown file.", "Markdown файлын көрсету мүмкін болмады."],
    fileReady: ["Файл загружен", "File loaded", "Файл жүктелді"],
    fileEmpty: ["Файл пуст", "File is empty", "Файл бос"],
    fileEdited: ["Текст изменён", "Text edited", "Мәтін өзгертілді"],
    fileOpenError: ["Не удалось открыть файл.", "Could not open the file.", "Файл ашылмады."],
    dropOneDocument: ["Перетащите один документ.", "Drop one document.", "Бір құжатты сүйреңіз."],
    connectionClosed: ["Bluetooth-соединение закрыто. При отправке приложение подключится снова.", "Bluetooth disconnected. The app will reconnect when you send.", "Bluetooth ажыратылды. Жібергенде қолданба қайта қосылады."],
    badgeDisconnected: ["Значок отключён.", "Badge disconnected.", "Белгіше ажыратылды."],
    resumeConnected: ["Значок подключён. Проверьте страницу {index} перед продолжением.", "Badge connected. Check page {index} before resuming.", "Белгіше қосылды. Жалғастырмас бұрын {index}-бетті тексеріңіз."],
    badgeReady: ["Значок подключён. Можно отправить файлы.", "Badge connected. Ready to send files.", "Белгіше қосылды. Файлдарды жіберуге болады."],
    noDeviceFound: ["Значок не выбран. Включите на нём Bluetooth и повторите поиск.", "No device selected. Enable Bluetooth mode on the badge to find it.", "Құрылғы таңдалмады. Іздеу үшін белгішеде Bluetooth режимін қосыңыз."],
    noDevice: ["Значок не выбран.", "No device selected.", "Құрылғы таңдалмады."],
    encoding: ["Готовим JPEG…", "Preparing JPEGs…", "JPEG дайындалуда…"],
    chooseBadge: ["Выберите значок для отправки.", "Choose a badge to send to.", "Файл жіберілетін белгішені таңдаңыз."],
    frameProgress: ["Готовим кадры · {done} из {total}", "Preparing frames · {done} of {total}", "Кадрлар дайындалуда · {done} / {total}"],
    sending: ["Отправляем на значок. Оставьте вкладку открытой.", "Sending to the badge. Keep this tab open.", "Белгішеге жіберілуде. Осы қойындыны ашық қалдырыңыз."],
    waiting: ["Ждём ответа от значка. Если режим передачи выключился, снова включите Bluetooth на значке.", "Waiting for the badge. If transfer mode has ended, turn Bluetooth on again on the badge.", "Белгіше күтілуде. Жүктеу режимі өшсе, белгішеде Bluetooth режимін қайта қосыңыз."],
    sendingMedia: ["Отправка файла · {index} из {total}…", "Sending media · {index} of {total}…", "Медиа жіберілуде · {index} / {total}…"],
    sendingPage: ["Отправка страницы · {index} из {total}…", "Sending page · {index} of {total}…", "Бет жіберілуде · {index} / {total}…"],
    waitMedia: ["Ждём подтверждения приёма файла {index}…", "Waiting for confirmation of media item {index}…", "{index}-медиафайлдың растауы күтілуде…"],
    waitPage: ["Ожидаем подтверждение страницы · {index}…", "Waiting for confirmation of page {index}…", "{index}-беттің растауы күтілуде…"],
    mediaSent: ["Значок подтвердил приём файлов · {count} из {total}. Сеанс закрыт.", "The badge acknowledged {count} of {total} media items. Session closed.", "Белгіше {total} медиафайлдың {count} данасын қабылдағанын растады. Сеанс жабылды."],
    pageSent: ["Значок подтвердил приём страницы {index}. Сеанс передачи закрыт.", "The badge acknowledged page {index}. Transfer session closed.", "Белгіше {index}-бетті қабылдағанын растады. Жіберу сеансы жабылды."],
    allSent: ["Значок подтвердил приём всех JPEG · {pages}. Сеанс передачи закрыт.", "The badge acknowledged all JPEGs · {pages}. Transfer session closed.", "Белгіше барлық JPEG файлын қабылдағанын растады · {pages}. Жіберу сеансы жабылды."],
    downloadReady: ["Файл подготовлен к скачиванию.", "The file is ready to download.", "Файл жүктеп алуға дайын."],
    prepFailed: ["Не удалось подготовить файлы.", "Could not prepare the files.", "Файлдар дайындалмады."],
    partial: ["Подтверждено JPEG: {count} из {total}.", "JPEGs acknowledged: {count} of {total}.", "Расталған JPEG: {count} / {total}."],
    resumeHint: ["Если страница {index} не появилась, снова включите Bluetooth на значке и продолжите с неё.", "If page {index} is missing, turn Bluetooth back on on the badge and resume from it.", "{index}-бет көрінбесе, белгішеде Bluetooth режимін қайта қосып, сол беттен жалғастырыңыз."],
    partialError: ["{partial} {reason} {hint}", "{partial} {reason} {hint}", "{partial} {reason} {hint}"],
    frameReadError: ["Не удалось получить кадр из видео.", "Could not read a video frame.", "Видеодан кадр алу мүмкін болмады."],
    videoOpenError: ["Браузер не смог открыть видео.", "The browser could not open the video.", "Браузер видеоны аша алмады."],
    gifBrowser: ["Для анимированного GIF откройте приложение в актуальном Chrome или Edge.", "Open the app in an up-to-date version of Chrome or Edge to use animated GIFs.", "Анимациялық GIF үшін қолданбаны жаңартылған Chrome немесе Edge браузерінде ашыңыз."],
    noGifFrames: ["В GIF не найдено кадров.", "No frames found in the GIF.", "GIF файлынан кадр табылмады."],
    videoPlayError: ["Браузер не смог показать видео.", "The browser could not play the video.", "Браузер видеоны ойната алмады."],
    videoLabel: ["Видео · {duration} с", "Video · {duration} s", "Видео · {duration} с"],
    supportedFormats: ["Выберите JPG, PNG, WebP, GIF, MP4, WebM или MOV.", "Choose JPG, PNG, WebP, GIF, MP4, WebM or MOV.", "JPG, PNG, WebP, GIF, MP4, WebM немесе MOV таңдаңыз."],
    oneMotion: ["Выберите одно видео или один GIF за раз. Фото можно добавлять пачкой.", "Choose one video or GIF at a time. Photos can be added in batches.", "Бір ретте бір видео немесе GIF таңдаңыз. Фотоларды топтап қосуға болады."],
    maxPhotos: ["Можно добавить до {max} фото за раз.", "You can add up to {max} photos at once.", "Бір ретте {max} фотоға дейін қосуға болады."],
    invalidFileSize: ["Нужны непустые файлы размером до 100 МБ.", "Choose non-empty files up to 100 MB each.", "Көлемі 100 МБ-тан аспайтын бос емес файлдарды таңдаңыз."],
    openingFiles: ["Открываем файлы…", "Opening files…", "Файлдар ашылуда…"],
    unsupportedCodec: ["Формат или кодек видео не поддерживается браузером.", "The browser does not support this video format or codec.", "Браузер бұл видео пішімін немесе кодегін қолдамайды."],
    noVideoTrack: ["В файле нет доступной видеодорожки.", "The file has no readable video track.", "Файлда оқылатын видео жолы жоқ."],
    cannotOpenNamed: ["Не удалось открыть «{name}».", "Could not open “{name}.”", "«{name}» файлы ашылмады."],
    openingMedia: ["Открываем медиафайлы…", "Opening media files…", "Медиафайлдар ашылуда…"],
    slideshowSummary: ["Слайд-шоу · {count} фото · {interval} с/фото", "Slideshow · {count} photos · {interval} s/photo", "Слайд-шоу · {count} фото · әр фотоға {interval} с"],
    photosSummary: ["{count} фото · JPEG 360 × 360", "{count} photos · 360 × 360 JPEG", "{count} фото · JPEG 360 × 360"],
    videoSummary: ["Видео · {duration} с · без звука", "Video · {duration} s · muted", "Видео · {duration} с · дыбыссыз"],
    gifSummary: ["Анимированный GIF · 360 × 360", "Animated GIF · 360 × 360", "Анимациялық GIF · 360 × 360"],
    emptyEditor: ["Добавьте фото, видео или GIF.", "Add photos, a video or GIF.", "Фото, видео немесе GIF қосыңыз."],
    noBluetooth: ["У страницы нет доступа к Web Bluetooth. Можно продолжить редактирование или открыть сайт в Chrome на Android либо в Chrome или Edge на компьютере с Bluetooth.","Web Bluetooth is unavailable on this page. Keep editing or open the site in Chrome on Android, or Chrome or Edge on a Bluetooth-enabled computer.","Бұл бетте Web Bluetooth қолжетімсіз. Өңдеуді жалғастырыңыз немесе сайтты Android жүйесінде Chrome арқылы не Bluetooth бар компьютерде Chrome немесе Edge арқылы ашыңыз."],
    bleSafari: ["На iPad и iPhone нужен Safari с расширением Web Bluetooth, например beacio (iPadOS или iOS 18+). В настройках Safari включите расширение, разрешите ему доступ к этому сайту и повторите подключение.","On iPad or iPhone, use Safari with a Web Bluetooth extension such as beacio (iPadOS or iOS 18+). Enable it in Safari settings, allow access to this site and try connecting again.","iPad немесе iPhone үшін Safari баптауларында beacio сияқты Web Bluetooth кеңейтімін қосыңыз (iPadOS немесе iOS 18+). Осы сайтқа рұқсат беріп, қайта қосылып көріңіз."],
    bleFirefox: ["Для Firefox на компьютере можно попробовать расширение WebBT. Оно также требует установки WebBT Server. После установки обновите страницу, предварительно сохранив работу.","For desktop Firefox you can try WebBT. It also requires WebBT Server. Save your work before reloading the page after installation.","Компьютердегі Firefox үшін WebBT кеңейтімін және WebBT Server бағдарламасын орнатып көруге болады. Бетті жаңартпас бұрын жұмысыңызды сақтаңыз."],
    wrongProtocol: ["Значок использует другой протокол передачи.", "The badge uses a different transfer protocol.", "Белгіше басқа жіберу протоколын қолданады."],
    badgeLostWhileConnecting: ["Не удалось установить связь со значком.", "The badge disconnected while connecting.", "Қосылу кезінде белгіше ажыратылды."],
    missingService: ["На выбранном значке нет сервиса передачи Beambox 01F0.", "The selected device has no Beambox 01F0 transfer service.", "Таңдалған құрылғыда Beambox 01F0 жіберу қызметі жоқ."],
    connectionLost: ["Связь со значком потеряна.", "Connection to the badge was lost.", "Белгішемен байланыс үзілді."],
    rejected: ["Значок отклонил страницу {page} ({phase}).", "The badge rejected item {page} ({phase}).", "Белгіше {page}-элементті қабылдамады ({phase})."],
    noReply: ["Нет ответа от значка при отправке страницы {page} ({phase}).", "The badge did not respond for item {page} ({phase}).", "Белгіше {page}-элементке жауап бермеді ({phase})."],
    unavailableBefore: ["Не удалось подключиться к значку для отправки страницы {page}. Включите на нём Bluetooth и повторите отправку.", "Badge unavailable before item {page}. Turn on Bluetooth on the badge and retry.", "{page}-элементті жіберу алдында белгіше қолжетімсіз. Белгішеде Bluetooth қосып, қайта жіберіңіз."],
    alreadySending: ["Передача уже идёт.", "A transfer is already in progress.", "Жіберу жүріп жатыр."],
    nothingToSend: ["Нет страниц для передачи.", "There is nothing to send.", "Жіберетін файл жоқ."],
    badgeStorage: ["Память значка · 16 МБ", "Badge storage · 16 MB", "Белгіше жады · 16 МБ"],
    resetCounter: ["Сбросить счётчик", "Reset counter", "Есептегішті нөлдеу"],
    sessionBytes: ["Отправлено за сеанс: {size}", "Sent this session: {size}", "Осы сеанста жіберілді: {size}"],
    deviceBytes: ["Свободно по Bluetooth: {size}", "Free via Bluetooth: {size}", "Bluetooth бойынша бос орын: {size}"],
    estimatedBytes: ["Свободно примерно {size}", "About {size} free", "Шамамен {size} бос"],
    plannedBytes: ["К отправке: {size}", "To send: {size}", "Жіберіледі: {size}"],
    sentBytes: ["Отправлено: {size}", "Sent: {size}", "Жіберілді: {size}"],
    measuringBytes: ["Считаем размер…", "Calculating size…", "Көлемі есептелуде…"],
    unknownBytes: ["Размер неизвестен", "Size unavailable", "Көлемі белгісіз"],
    overBytes: ["Может не хватить {size}. Уменьшите качество или количество файлов.", "You may need {size} more. Reduce quality or send fewer files.", "Тағы {size} қажет болуы мүмкін. Сапаны немесе файл санын азайтыңыз."],
    storageFull: ["На значке недостаточно места для этих файлов.", "There is not enough space on the badge for this transfer.", "Бұл файлдарды жіберуге белгішеде орын жеткіліксіз."],
    closedBefore: ["Значок завершил Bluetooth-сеанс до отправки страницы {page}.", "The badge closed Bluetooth before item {page}.", "Белгіше {page}-элемент алдында Bluetooth сеансын жапты."],
    startUpload: ["начало загрузки", "starting upload", "жүктеуді бастау"],
    writingData: ["запись данных", "writing data", "дерек жазу"],
    packetPosition: ["пакет {index} из {total}", "packet {index} of {total}", "пакет {index} / {total}"],
    jpegReceipt: ["приём JPEG", "JPEG receipt", "JPEG қабылдау"],
    writeFailed: ["Сбой записи страницы {page}, пакет {index} из {total}. {detail}", "Failed to write item {page}, packet {index} of {total}. {detail}", "{page}-элементті, {total} пакеттің {index}-пакетін жазу сәтсіз аяқталды. {detail}"],
  };

  function read(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function save(key, value) {
    try { localStorage.setItem(key, value); } catch { /* The browser may restrict storage for local files. */ }
  }

  function browserLanguage() {
    for (const tag of [...(navigator.languages || []), navigator.language]) {
      if (!tag) continue;
      try {
        const code = new Intl.Locale(tag.replaceAll("_","-")).language;
        if (languages.includes(code)) return code;
      } catch { /* Skip invalid browser locale tags. */ }
    }
    return "en";
  }
  // The static Pages build uses the same translations as the offline editor.
  let language;
  if (typeof document === "undefined") {
    return { names, translate(code, key) { language = code; return t(key); } };
  }
  const pageLanguage = document.documentElement.dataset.locale;
  const remembered = read("beambox-language");
  let automatic = !pageLanguage && !languages.includes(remembered);
  language = pageLanguage || (automatic ? browserLanguage() : remembered);
  const themeOptions = ["system", "light", "dark"];
  const rememberedTheme = read("beambox-site-theme");
  let siteTheme = themeOptions.includes(rememberedTheme) ? rememberedTheme : "system";
  const darkPreference = matchMedia("(prefers-color-scheme: dark)");

  function t(key, args = {}) {
    const forms = strings[key];
    if (!forms) return key;
    let text = forms[builtIn.indexOf(language)] ?? BadgeTranslations[language]?.[key] ?? forms[1];
    if (typeof text !== "string") {
      const rule = new Intl.PluralRules(language).select(args.count);
      text = text[rule] || text.other;
    }
    return text.replace(/\{(\w+)\}/g, (_, field) => {
      const value = format(args[field]);
      return language === "ar" && value ? "\u2068" + value + "\u2069" : value;
    });
  }

  const msg = (key, args) => ({ key, args });
  const format = (value) => value && typeof value === "object" && value.key ? t(value.key, value.args) : String(value ?? "");
  function error(key, args) {
    const e = new Error(t(key, args));
    e.translation = msg(key, args);
    return e;
  }

  function translateStatic() {
    document.documentElement.lang = language === "zh" ? "zh-Hans" : language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    const guide = document.getElementById("guide-link");
    if (guide) {
      document.title = language === "ru" ? "E-badge studio — редактор для значков Beambox" :
        t("title") + " — " + t("intro") + " · Beambox";
      guide.href = "guide-" + language + ".html";
      guide.textContent = t("about") + " · FAQ";
    } else document.title = t("title");
    for (const [attribute, destination] of [["data-i18n", null], ["data-i18n-label", "aria-label"], ["data-i18n-title", "title"], ["data-i18n-placeholder", "placeholder"], ["data-i18n-alt", "alt"]]) {
      for (const node of document.querySelectorAll(`[${attribute}]`)) {
        const label = t(node.getAttribute(attribute));
        if (destination) node.setAttribute(destination, label);
        else node.textContent = label;
      }
    }
  }

  function applyTheme() {
    document.documentElement.dataset.siteTheme = siteTheme === "system"
      ? (darkPreference.matches ? "dark" : "light")
      : siteTheme;
  }

  applyTheme();
  translateStatic();
  darkPreference.addEventListener("change", applyTheme);
  const languageSelect = document.getElementById("site-language");
  const themeSelect = document.getElementById("site-theme");
  function orderLanguages() {
    const codes = [language,...languages.filter(code => code !== language)];
    languageSelect.replaceChildren(...codes.map(code => {
      const option = new Option(names[code],code);
      option.lang = code === "zh" ? "zh-Hans" : code;
      return option;
    }));
    languageSelect.value = language;
  }
  orderLanguages();
  themeSelect.value = siteTheme;
  function applyLanguage(code) {
    language = code;
    orderLanguages();
    translateStatic();
    document.dispatchEvent(new Event("badge-language"));
  }
  languageSelect.addEventListener("change", () => {
    if (!languages.includes(languageSelect.value)) return;
    automatic = false;
    save("beambox-language", languageSelect.value);
    if (pageLanguage && location.protocol === "https:") {
      history.replaceState(null, "", languageSelect.value + ".html" + location.search + location.hash);
    }
    applyLanguage(languageSelect.value);
  });
  window.addEventListener("languagechange", () => {
    if (automatic) applyLanguage(browserLanguage());
  });
  themeSelect.addEventListener("change", () => {
    if (!themeOptions.includes(themeSelect.value)) return;
    siteTheme = themeSelect.value;
    save("beambox-site-theme", siteTheme);
    applyTheme();
  });

  return { t, msg, format, error, get language() { return language; } };
})();
