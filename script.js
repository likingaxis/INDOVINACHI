const homeScreen = document.getElementById("home-screen");
const editorScreen = document.getElementById("editor-screen");

const createBoardBtn = document.getElementById("create-board-btn");
const importConfigBtn = document.getElementById("import-config-btn");

const importImagesBtn = document.getElementById("import-images-btn");
const exportBtn = document.getElementById("export-btn");

const imageInput = document.getElementById("image-input");
const singleImageInput = document.getElementById("single-image-input");
const zipImportInput = document.getElementById("zip-import-input");

const boardGrid = document.getElementById("board-grid");
const boardStatusText = document.getElementById("board-status-text");
const validationList = document.getElementById("validation-list");

const toggleEditorModeBtn = document.getElementById("toggle-editor-mode-btn");
const resetExcludedBtn = document.getElementById("reset-excluded-btn");

const menuBtn = document.getElementById("menu-btn");
const menuDropdown = document.getElementById("menu-dropdown");
const modePill = document.getElementById("mode-pill");

const board = {
  cards: []
};

let cardCounter = 0;
let selectedCardId = null;
let isEditorMode = false;
let pendingImageCardId = null;

// -------------------------
// Utility base
// -------------------------
function generateCardId() {
  cardCounter += 1;
  return `card-${cardCounter}`;
}

function getCardById(cardId) {
  return board.cards.find(card => card.id === cardId) || null;
}

function revokeCardImage(card) {
  if (card && card.imageSrc) {
    URL.revokeObjectURL(card.imageSrc);
  }
}

function clearBoardObjectUrls() {
  board.cards.forEach(card => {
    revokeCardImage(card);
  });
}

function createEmptyCard() {
  return {
    id: generateCardId(),
    name: "",
    fileName: "",
    imageSrc: "",
    imageFile: null,
    excluded: false,
    loaded: false
  };
}

function createImportedCard(name, fileName, imageFile = null, imageSrc = "") {
  return {
    id: generateCardId(),
    name: name || "",
    fileName: fileName || "",
    imageSrc,
    imageFile,
    excluded: false,
    loaded: !!imageSrc
  };
}

function openBoardScreen() {
  homeScreen.style.display = "none";
  editorScreen.style.display = "block";
}

function createBoard() {
  clearBoardObjectUrls();

  board.cards = [];
  selectedCardId = null;
  pendingImageCardId = null;
  isEditorMode = false;

  openBoardScreen();
  closeMenu();
  syncEditorActions();
  renderBoard();
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function blobToFile(blob, fileName) {
  return new File([blob], fileName, {
    type: blob.type || "application/octet-stream"
  });
}

// -------------------------
// Menu
// -------------------------
function closeMenu() {
  if (menuDropdown) {
    menuDropdown.classList.remove("open");
  }
}

function toggleMenu() {
  if (menuDropdown) {
    menuDropdown.classList.toggle("open");
  }
}

// -------------------------
// Validazione
// -------------------------
function getBoardValidation() {
  const errors = [];
  let completeCards = 0;

  board.cards.forEach((card, index) => {
    const cardNumber = index + 1;
    const label = card.name.trim() || `Card ${cardNumber}`;
    const hasName = card.name.trim() !== "";
    const hasImage = card.loaded && card.imageSrc !== "";

    if (hasName && hasImage) {
      completeCards += 1;
      return;
    }

    if (!hasName && !hasImage) {
      errors.push(`${label}: mancano sia il nome sia l'immagine.`);
      return;
    }

    if (!hasName) {
      errors.push(`${label}: manca il nome.`);
    }

    if (!hasImage) {
      errors.push(`${label}: manca l'immagine.`);
    }
  });

  return {
    totalCards: board.cards.length,
    completeCards,
    errors,
    isReady: board.cards.length > 0 && errors.length === 0
  };
}

function renderValidation() {
  const validation = getBoardValidation();

  if (isEditorMode) {
    boardStatusText.textContent = `Modalità modifica · ${validation.completeCards} di ${validation.totalCards} card complete`;
  } else {
    const excludedCount = board.cards.filter(card => {
      const hasName = card.name.trim() !== "";
      const hasImage = card.loaded && card.imageSrc !== "";
      return hasName && hasImage && card.excluded;
    }).length;

    boardStatusText.textContent = `Modalità gioco · ${excludedCount} escluse su ${validation.totalCards}`;
  }

  validationList.innerHTML = "";

  if (board.cards.length === 0) {
    const item = document.createElement("li");
    item.textContent = isEditorMode
      ? "Tabellone vuoto. Aggiungi una card o usa Batch images."
      : "Il tabellone è vuoto. Tocca la matita per iniziare a modificarlo.";
    validationList.appendChild(item);
    return;
  }

  if (!isEditorMode && validation.errors.length === 0) {
    const item = document.createElement("li");
    item.textContent = "Tutte le card sono pronte per giocare.";
    validationList.appendChild(item);
    return;
  }

  if (validation.errors.length === 0) {
    const item = document.createElement("li");
    item.textContent = "Tutte le card presenti sono complete.";
    validationList.appendChild(item);
    return;
  }

  validation.errors.forEach(error => {
    const item = document.createElement("li");
    item.textContent = error;
    validationList.appendChild(item);
  });
}

// -------------------------
// Card management
// -------------------------
function addEmptyCard() {
  const newCard = createEmptyCard();
  board.cards.push(newCard);
  selectedCardId = newCard.id;
  renderBoard();
}

function addFilesToBoard(files) {
  const validFiles = Array.from(files).filter(file =>
    file.type.startsWith("image/")
  );

  validFiles.forEach(file => {
    const newCard = createEmptyCard();

    newCard.fileName = file.name;
    newCard.imageFile = file;
    newCard.imageSrc = URL.createObjectURL(file);
    newCard.loaded = true;
    newCard.name = file.name.replace(/\.[^/.]+$/, "");

    board.cards.push(newCard);
    selectedCardId = newCard.id;
  });

  renderBoard();
}

function updateCardName(cardId, newName) {
  const card = getCardById(cardId);
  if (!card) return;

  card.name = newName;
  renderValidation();
  syncEditorActions();
}

function selectCard(cardId) {
  if (!isEditorMode) return;

  selectedCardId = cardId;
  syncEditorActions();
  renderBoard();
}

function setCardImage(cardId, file) {
  const card = getCardById(cardId);

  if (!card || !file || !file.type.startsWith("image/")) return;

  revokeCardImage(card);

  card.fileName = file.name;
  card.imageFile = file;
  card.imageSrc = URL.createObjectURL(file);
  card.loaded = true;

  if (!card.name.trim()) {
    card.name = file.name.replace(/\.[^/.]+$/, "");
  }

  renderBoard();
}

function removeCardImage(cardId) {
  const card = getCardById(cardId);
  if (!card) return;

  revokeCardImage(card);

  card.imageSrc = "";
  card.imageFile = null;
  card.loaded = false;

  renderBoard();
}

function deleteCard(cardId) {
  const cardIndex = board.cards.findIndex(card => card.id === cardId);
  if (cardIndex === -1) return;

  const cardToDelete = board.cards[cardIndex];
  revokeCardImage(cardToDelete);

  board.cards.splice(cardIndex, 1);

  if (selectedCardId === cardId) {
    selectedCardId = null;
  }

  if (pendingImageCardId === cardId) {
    pendingImageCardId = null;
  }

  renderBoard();
}

// -------------------------
// ZIP Export / Import
// -------------------------
async function exportBoardZip() {
  const zip = new JSZip();

  const config = {
    version: 1,
    cards: board.cards.map(card => ({
      name: card.name,
      fileName: card.fileName
    }))
  };

  zip.file("config.json", JSON.stringify(config, null, 2));

  for (const card of board.cards) {
    if (card.imageFile && card.fileName) {
      zip.file(`images/${card.fileName}`, card.imageFile);
    }
  }

  const blob = await zip.generateAsync({ type: "blob" });
  downloadBlob(blob, "tabellone-indovina-chi.zip");
}

async function importBoardZip(file) {
  try {
    const zip = await JSZip.loadAsync(file);

    const configEntry = zip.file("config.json");
    if (!configEntry) {
      alert("ZIP non valido: manca config.json");
      return;
    }

    const configText = await configEntry.async("string");
    const parsedData = JSON.parse(configText);

    if (!parsedData || !Array.isArray(parsedData.cards)) {
      alert("config.json non valido.");
      return;
    }

    clearBoardObjectUrls();

    const importedCards = [];

    for (const cardData of parsedData.cards) {
      const fileName = cardData.fileName || "";
      let imageFile = null;
      let imageSrc = "";

      if (fileName) {
        const imageEntry = zip.file(`images/${fileName}`);
        if (imageEntry) {
          const blob = await imageEntry.async("blob");
          imageFile = blobToFile(blob, fileName);
          imageSrc = URL.createObjectURL(imageFile);
        }
      }

      importedCards.push(
        createImportedCard(cardData.name, fileName, imageFile, imageSrc)
      );
    }

    board.cards = importedCards;
    selectedCardId = null;
    pendingImageCardId = null;
    isEditorMode = false;

    openBoardScreen();
    closeMenu();
    syncEditorActions();
    renderBoard();
  } catch (error) {
    console.error(error);
    alert("Errore durante l'import dello ZIP.");
  }
}

// -------------------------
// Modalità gioco/editor
// -------------------------
function toggleCardExcluded(cardId) {
  const card = getCardById(cardId);
  if (!card) return;

  const hasName = card.name.trim() !== "";
  const hasImage = card.loaded && card.imageSrc !== "";

  if (!hasName || !hasImage) return;

  card.excluded = !card.excluded;
  renderBoard();
}

function resetExcludedCards() {
  board.cards.forEach(card => {
    card.excluded = false;
  });

  renderBoard();
}

function setEditorMode(nextValue) {
  isEditorMode = nextValue;

  if (!isEditorMode) {
    selectedCardId = null;
    pendingImageCardId = null;
  }

  closeMenu();
  syncEditorActions();
  renderBoard();
}

// -------------------------
// Render
// -------------------------
function getCardState(card) {
  const hasName = card.name.trim() !== "";
  const hasImage = card.loaded && card.imageSrc !== "";

  if (!hasName && !hasImage) return "empty";
  if (hasName && hasImage) return "complete";
  return "partial";
}

function createCardElement(card) {
  const cardElement = document.createElement("div");
  cardElement.dataset.cardId = card.id;
  cardElement.classList.add("card");

  if (isEditorMode && card.id === selectedCardId) {
    cardElement.classList.add("selected");
  }

  if (!isEditorMode && card.excluded) {
    cardElement.classList.add("excluded", "flipped");
  }

  const cardInner = document.createElement("div");
  cardInner.classList.add("card-inner");

  const cardFront = document.createElement("div");
  cardFront.classList.add("card-face", "card-front");

  const cardBack = document.createElement("div");
  cardBack.classList.add("card-face", "card-back");

  if (isEditorMode) {
    const deleteButton = document.createElement("button");
    deleteButton.textContent = "❌";
    deleteButton.type = "button";
    deleteButton.classList.add("card-delete-btn");
    deleteButton.addEventListener("click", event => {
      event.stopPropagation();
      deleteCard(card.id);
    });
    cardFront.appendChild(deleteButton);
  }

  const imageArea = document.createElement("div");
  imageArea.classList.add("card-image-area");

  if (isEditorMode) {
    const overlay = document.createElement("div");
    overlay.classList.add("card-image-overlay");
    overlay.textContent = card.imageSrc
      ? "Cambia immagine"
      : "Aggiungi immagine";
    imageArea.appendChild(overlay);
  }

  imageArea.addEventListener("click", event => {
    if (!isEditorMode) return;

    event.stopPropagation();
    pendingImageCardId = card.id;
    selectedCardId = card.id;
    singleImageInput.click();
  });

  if (card.imageSrc) {
    const image = document.createElement("img");
    image.src = card.imageSrc;
    image.alt = card.name || "Immagine personaggio";
    imageArea.appendChild(image);
  } else {
    const placeholder = document.createElement("p");
    placeholder.textContent = isEditorMode
      ? "Tocca per aggiungere immagine"
      : "Nessuna immagine";
    placeholder.classList.add("card-placeholder");
    imageArea.appendChild(placeholder);
  }

  cardFront.appendChild(imageArea);

  if (isEditorMode) {
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.value = card.name;
    nameInput.placeholder = "Nome personaggio";
    nameInput.classList.add("card-name-input-inline");

    nameInput.addEventListener("click", event => {
      event.stopPropagation();
    });

    nameInput.addEventListener("input", event => {
      updateCardName(card.id, event.target.value);
    });

    cardFront.appendChild(nameInput);

    const stateText = document.createElement("p");
    stateText.classList.add("card-state");
    stateText.textContent = `Stato: ${getCardState(card)}`;
    cardFront.appendChild(stateText);
  } else {
    const title = document.createElement("p");
    title.textContent = card.name || "Nome mancante";
    title.classList.add("card-title");
    cardFront.appendChild(title);
  }

  const backLabel = document.createElement("div");
  backLabel.classList.add("card-back-label");
  backLabel.textContent = card.name || "Esclusa";
  cardBack.appendChild(backLabel);

  cardInner.appendChild(cardFront);
  cardInner.appendChild(cardBack);
  cardElement.appendChild(cardInner);

  cardElement.addEventListener("click", () => {
    if (isEditorMode) {
      selectCard(card.id);
    } else {
      toggleCardExcluded(card.id);
    }
  });

  return cardElement;
}

function renderBoard() {
  boardGrid.innerHTML = "";

  if (board.cards.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.classList.add("board-empty-message");
    emptyMessage.textContent = isEditorMode
      ? "Nessuna card presente."
      : "Nessuna card presente. Passa in modalità editor per iniziare.";
    boardGrid.appendChild(emptyMessage);
  }

  board.cards.forEach(card => {
    const cardElement = createCardElement(card);
    boardGrid.appendChild(cardElement);
  });

  if (isEditorMode) {
    const addCardElement = document.createElement("div");
    addCardElement.classList.add("card", "add");

    const addCardInner = document.createElement("div");
    addCardInner.classList.add("card-inner");

    const addFront = document.createElement("div");
    addFront.classList.add("card-face", "card-front", "card-add-face");

    const plusText = document.createElement("p");
    plusText.classList.add("add-card-plus");
    plusText.textContent = "+";

    const labelText = document.createElement("p");
    labelText.classList.add("add-card-label");
    labelText.textContent = "Aggiungi card";

    addFront.appendChild(plusText);
    addFront.appendChild(labelText);
    addCardInner.appendChild(addFront);
    addCardElement.appendChild(addCardInner);

    addCardElement.addEventListener("click", () => {
      addEmptyCard();
    });

    boardGrid.appendChild(addCardElement);
    
  }
  syncResponsiveBoardSize();
  renderValidation();
  syncEditorActions();
}

function syncEditorActions() {
  if (importImagesBtn) {
    importImagesBtn.disabled = !isEditorMode;
  }

  if (exportBtn) {
    exportBtn.disabled = false;
  }

  if (importConfigBtn) {
    importConfigBtn.disabled = false;
  }

  if (resetExcludedBtn) {
    resetExcludedBtn.disabled = isEditorMode;
    resetExcludedBtn.style.display = (!isEditorMode && board.cards.length > 0) ? "flex" : "none";
  }

  if (toggleEditorModeBtn) {
    toggleEditorModeBtn.textContent = isEditorMode ? "✅" : "✏️";
    toggleEditorModeBtn.setAttribute(
      "aria-label",
      isEditorMode ? "Fine modifica" : "Apri editor"
    );
    toggleEditorModeBtn.title = isEditorMode ? "Fine modifica" : "Editor";
  }

  if (modePill) {
    modePill.textContent = isEditorMode ? "Editor" : "Gioco";
    modePill.classList.toggle("editor", isEditorMode);
  }
}

// -------------------------
// Event listeners
// -------------------------
createBoardBtn.addEventListener("click", () => {
  createBoard();
});

if (menuBtn) {
  menuBtn.addEventListener("click", event => {
    event.stopPropagation();
    toggleMenu();
  });
}

document.addEventListener("click", event => {
  if (!menuDropdown || !menuBtn) return;

  const clickedInsideMenu = menuDropdown.contains(event.target);
  const clickedMenuButton = menuBtn.contains(event.target);

  if (!clickedInsideMenu && !clickedMenuButton) {
    closeMenu();
  }
});

if (importConfigBtn) {
  importConfigBtn.addEventListener("click", () => {
    closeMenu();
    zipImportInput.click();
  });
}

zipImportInput.addEventListener("change", async event => {
  const file = event.target.files[0];

  if (!file) {
    zipImportInput.value = "";
    return;
  }

  await importBoardZip(file);
  zipImportInput.value = "";
});

if (importImagesBtn) {
  importImagesBtn.addEventListener("click", () => {
    closeMenu();
    imageInput.click();
  });
}

imageInput.addEventListener("change", event => {
  const files = event.target.files;
  addFilesToBoard(files);
  imageInput.value = "";
});

if (exportBtn) {
  exportBtn.addEventListener("click", async () => {
    closeMenu();
    await exportBoardZip();
  });
}

toggleEditorModeBtn.addEventListener("click", () => {
  setEditorMode(!isEditorMode);
});

resetExcludedBtn.addEventListener("click", () => {
  resetExcludedCards();
});

singleImageInput.addEventListener("change", event => {
  const file = event.target.files[0];
  const targetCardId = pendingImageCardId || selectedCardId;

  if (!file || !targetCardId) {
    singleImageInput.value = "";
    pendingImageCardId = null;
    return;
  }

  setCardImage(targetCardId, file);

  selectedCardId = targetCardId;
  pendingImageCardId = null;
  singleImageInput.value = "";
});

const themeToggle = document.getElementById("theme-toggle");
const themeToggleHome = document.getElementById("theme-toggle-home");

function updateThemeButtons(isDark) {
  const icon = isDark ? "☀️" : "🌙";

  if (themeToggle) {
    themeToggle.textContent = icon;
  }

  if (themeToggleHome) {
    themeToggleHome.textContent = icon;
  }
}

function loadTheme() {
  const saved = localStorage.getItem("theme");
  const isDark = saved === "dark";

  document.body.classList.toggle("dark", isDark);
  updateThemeButtons(isDark);
}

function toggleTheme() {
  const isDark = document.body.classList.toggle("dark");

  localStorage.setItem("theme", isDark ? "dark" : "light");
  updateThemeButtons(isDark);
}

if (themeToggle) {
  themeToggle.addEventListener("click", toggleTheme);
}

if (themeToggleHome) {
  themeToggleHome.addEventListener("click", toggleTheme);
}
const helpBtn = document.getElementById("help-btn");
const helpModal = document.getElementById("help-modal");
const helpBackdrop = document.getElementById("help-backdrop");
const helpCloseBtn = document.getElementById("help-close-btn");

function openHelpModal() {
  if (!helpModal) return;
  helpModal.classList.add("open");
}

function closeHelpModal() {
  if (!helpModal) return;
  helpModal.classList.remove("open");
}

if (helpBtn) {
  helpBtn.addEventListener("click", openHelpModal);
}

if (helpCloseBtn) {
  helpCloseBtn.addEventListener("click", closeHelpModal);
}

if (helpBackdrop) {
  helpBackdrop.addEventListener("click", closeHelpModal);
}

// chiusura con ESC (super utile UX)
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeHelpModal();
  }
});
window.addEventListener("resize", () => {
  syncResponsiveBoardSize();
});
function syncResponsiveBoardSize() {
  const root = document.documentElement;
  const totalCards = board.cards.length;

  if (!boardGrid || totalCards === 0) {
    root.style.setProperty("--board-card-min", "140px");
    root.style.setProperty("--board-card-gap", "14px");
    return;
  }

  const viewportWidth = window.innerWidth;

  if (viewportWidth <= 640) {
    if (totalCards <= 4) {
      root.style.setProperty("--board-card-min", "150px");
      root.style.setProperty("--board-card-gap", "14px");
    } else if (totalCards <= 8) {
      root.style.setProperty("--board-card-min", "120px");
      root.style.setProperty("--board-card-gap", "12px");
    } else if (totalCards <= 16) {
      root.style.setProperty("--board-card-min", "96px");
      root.style.setProperty("--board-card-gap", "10px");
    } else {
      root.style.setProperty("--board-card-min", "72px");
      root.style.setProperty("--board-card-gap", "8px");
    }
  } else if (viewportWidth <= 1024) {
    if (totalCards <= 8) {
      root.style.setProperty("--board-card-min", "150px");
      root.style.setProperty("--board-card-gap", "14px");
    } else if (totalCards <= 16) {
      root.style.setProperty("--board-card-min", "120px");
      root.style.setProperty("--board-card-gap", "12px");
    } else {
      root.style.setProperty("--board-card-min", "96px");
      root.style.setProperty("--board-card-gap", "10px");
    }
  } else {
    if (totalCards <= 12) {
      root.style.setProperty("--board-card-min", "170px");
      root.style.setProperty("--board-card-gap", "16px");
    } else if (totalCards <= 24) {
      root.style.setProperty("--board-card-min", "130px");
      root.style.setProperty("--board-card-gap", "12px");
    } else {
      root.style.setProperty("--board-card-min", "105px");
      root.style.setProperty("--board-card-gap", "10px");
    }
  }
}

window.addEventListener("resize", () => {
  syncResponsiveBoardSize();
});

// Stato iniziale
closeMenu();
syncEditorActions();
renderBoard();
syncResponsiveBoardSize();
loadTheme();
