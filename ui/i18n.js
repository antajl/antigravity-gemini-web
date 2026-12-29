const GWA_LOCALES = {
  ru: {
    placeholder: "Сообщение в Gemini Web (файлы и скриншоты через + или Ctrl+V)",
    toggleTitle: "Переключить режим Gemini Web",
    modelTitle: "Модель Gemini Web",
    modelHeader: "Модель",
    refreshModels: "Обновить список моделей",
    reasoningHeader: "Уровень рассуждений",
    autoLabel: "Авто",
    fallbackHint: "Нажмите Открыть в браузере (Alt+G)",
    contextBtn: "Контекст",
    contextTitle: "Передавать недавний контекст этого чата в Gemini Web",
    browserBtn: "Открыть в браузере",
    browserTitle: "Показать / скрыть окно Chrome (Alt+G)",
    attachTitle: "Прикрепить файл или изображение в Gemini Web",
    removeAttachTitle: "Убрать вложение",
    contextTag: "контекст",
    stop: "Стоп",
    copy: "Копировать",
    copied: "Скопировано",
    retry: "Повторить",
    delete: "Удалить",
    waiting: "Ожидание ответа Gemini Web...",
    stagePreparing: "подготовка...",
    stageUploading: "загружает файлы...",
    stageWaiting: "ждёт ответа...",
    stageThinking: "думает...",
    stageStreaming: "печатает...",
    stageRenaming: "переименовывает чат...",
    secSuffix: "с",
    streamError: "Ошибка Gemini Web",
    streamAborted: "Соединение прервалось до завершения ответа.",
    fileReadError: "Не удалось прочитать файл",
  },
  en: {
    placeholder: "Message Gemini Web (files and screenshots via + or Ctrl+V)",
    toggleTitle: "Toggle Gemini Web mode",
    modelTitle: "Gemini Web model",
    modelHeader: "Model",
    refreshModels: "Refresh model list",
    reasoningHeader: "Thinking effort",
    autoLabel: "Auto",
    fallbackHint: "Click Open in browser (Alt+G)",
    contextBtn: "Context",
    contextTitle: "Send recent messages from this chat to Gemini Web",
    browserBtn: "Open in browser",
    browserTitle: "Show / hide Chrome window (Alt+G)",
    attachTitle: "Attach file or image for Gemini Web",
    removeAttachTitle: "Remove attachment",
    contextTag: "context",
    stop: "Stop",
    copy: "Copy",
    copied: "Copied",
    retry: "Retry",
    delete: "Delete",
    waiting: "Waiting for Gemini Web response...",
    stagePreparing: "preparing...",
    stageUploading: "uploading files...",
    stageWaiting: "waiting...",
    stageThinking: "thinking...",
    stageStreaming: "typing...",
    stageRenaming: "renaming chat...",
    secSuffix: "s",
    streamError: "Gemini Web error",
    streamAborted: "Connection closed before response finished.",
    fileReadError: "Failed to read file",
  },
};

function gwaDetectLang() {
  try {
    const raw =
      (Array.isArray(navigator.languages) && navigator.languages[0]) ||
      navigator.language ||
      document.documentElement.lang ||
      "en";
    return /^ru\b/i.test(String(raw)) ? "ru" : "en";
  } catch {
    return "en";
  }
}

const gwaLang = gwaDetectLang();

function gwaT(key) {
  const dict = GWA_LOCALES[gwaLang] || GWA_LOCALES.en;
  return dict[key] || GWA_LOCALES.en[key] || key;
}
