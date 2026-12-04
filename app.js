// ===== バイト家計簿：動きの部分 =====

// localStorage に保存するときの名前（キー）
const RECORDS_KEY = 'records';

// 種類ごとの表示のしかた
const TYPE_LABELS = {
  income: '収入',
  expense: '支出',
  saving: '貯金'
};

// いま選ばれている種類（最初は「収入」）
let selectedType = 'income';

// 記録の一覧（ページを開いたときに localStorage から読み込む）
let records = loadRecords();

// ===== 画面の部品を取り出しておく =====
const tabButtons = document.querySelectorAll('.tab-btn');
const screens = document.querySelectorAll('.screen');
const recordForm = document.getElementById('record-form');
const inputDate = document.getElementById('input-date');
const inputAmount = document.getElementById('input-amount');
const inputMemo = document.getElementById('input-memo');
const typeButtons = document.querySelectorAll('.type-btn');
const errorMessage = document.getElementById('error-message');
const recordList = document.getElementById('record-list');
const emptyMessage = document.getElementById('empty-message');

// ===== 保存と読み込み =====

// localStorage から記録を読み込む
function loadRecords() {
  const saved = localStorage.getItem(RECORDS_KEY);
  if (!saved) {
    return [];
  }
  try {
    const parsed = JSON.parse(saved);
    // 配列でなければ壊れたデータとみなして空にする
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    // 文字が壊れていて読めないときも空から始める
    return [];
  }
}

// localStorage に記録を保存する
function saveRecords() {
  localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
}

// ===== 便利な関数 =====

// 今日の日付を「YYYY-MM-DD」の形で返す（日本時間など、端末の時刻で計算）
function getTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// 数字に3桁ごとのカンマを入れる（例：52000 → "52,000"）
function formatNumber(amount) {
  return amount.toLocaleString('ja-JP');
}

// 一覧用の日付表示（今年なら「12/03」、ほかの年なら「2025/12/03」）
function formatDate(dateString) {
  const [year, month, day] = dateString.split('-');
  const thisYear = String(new Date().getFullYear());
  return year === thisYear ? `${month}/${day}` : `${year}/${month}/${day}`;
}

// 金額の表示（収入は「+」、支出は「−」、貯金は「貯金」を付ける）
function formatAmount(record) {
  const number = formatNumber(record.amount);
  if (record.type === 'income') {
    return `+${number}`;
  }
  if (record.type === 'expense') {
    return `−${number}`;
  }
  return `貯金 ${number}`;
}

// ===== タブの切り替え =====

function showScreen(screenId) {
  // 画面：指定されたものだけ表示する
  screens.forEach((screen) => {
    screen.classList.toggle('is-active', screen.id === screenId);
  });
  // タブ：押されたものだけ色を変える
  tabButtons.forEach((button) => {
    button.classList.toggle('is-active', button.dataset.screen === screenId);
  });
  // 画面のいちばん上に戻す
  window.scrollTo(0, 0);
}

tabButtons.forEach((button) => {
  button.addEventListener('click', () => {
    showScreen(button.dataset.screen);
  });
});

// ===== 種類（収入／支出／貯金）の切り替え =====

function selectType(type) {
  selectedType = type;
  typeButtons.forEach((button) => {
    const isSelected = button.dataset.type === type;
    button.classList.toggle('is-selected', isSelected);
    button.setAttribute('aria-checked', String(isSelected));
  });
}

typeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    selectType(button.dataset.type);
  });
});

// ===== 記録の追加 =====

recordForm.addEventListener('submit', (event) => {
  // フォームの送信でページが再読み込みされないようにする
  event.preventDefault();

  const date = inputDate.value;
  const amountText = inputAmount.value.trim();
  const amount = Number(amountText);
  const memo = inputMemo.value.trim();

  // 入力のチェック
  if (!date) {
    errorMessage.textContent = '日付を入力してください';
    return;
  }
  if (amountText === '' || amount < 1) {
    errorMessage.textContent = '金額は1円以上で入力してください';
    return;
  }
  if (!Number.isInteger(amount)) {
    errorMessage.textContent = '金額は小数を使わず、円単位の整数で入力してください';
    return;
  }

  // 問題なければエラーを消す
  errorMessage.textContent = '';

  // CLAUDE.md「2-4. データの形」のとおりの形で記録を作る
  const newRecord = {
    id: String(Date.now()),
    date: date,
    type: selectedType,
    amount: amount,
    memo: memo
  };

  records.push(newRecord);
  saveRecords();
  renderRecords();

  // 次の入力のために金額とメモを空にする（日付と種類はそのまま）
  inputAmount.value = '';
  inputMemo.value = '';
});

// ===== 記録の削除 =====

function deleteRecord(id) {
  records = records.filter((record) => record.id !== id);
  saveRecords();
  renderRecords();
}

// ===== 記録の一覧を表示 =====

function renderRecords() {
  // 並び順：新しい日付が上。同じ日付なら後から追加したもの（idが大きい）が上
  const sorted = [...records].sort((a, b) => {
    if (a.date !== b.date) {
      return a.date < b.date ? 1 : -1;
    }
    return Number(b.id) - Number(a.id);
  });

  // いったん一覧を空にしてから作り直す
  recordList.innerHTML = '';

  sorted.forEach((record) => {
    const item = document.createElement('li');
    item.className = 'record-item';

    const dateEl = document.createElement('span');
    dateEl.className = 'record-date';
    dateEl.textContent = formatDate(record.date);

    // メモが空のときは種類の名前を代わりに出す
    // （textContent を使うので、メモに記号が入っていても安全に表示される）
    const memoEl = document.createElement('span');
    memoEl.className = 'record-memo';
    memoEl.textContent = record.memo || TYPE_LABELS[record.type];

    const amountEl = document.createElement('span');
    amountEl.className = `record-amount ${record.type}`;
    amountEl.textContent = formatAmount(record);

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'delete-btn';
    deleteBtn.textContent = '削除';
    deleteBtn.addEventListener('click', () => {
      deleteRecord(record.id);
    });

    item.append(dateEl, memoEl, amountEl, deleteBtn);
    recordList.appendChild(item);
  });

  // 記録が0件のときだけ「まだ記録がありません」を出す
  emptyMessage.hidden = sorted.length > 0;
}

// ===== ページを開いたときの準備 =====
inputDate.value = getTodayString();
renderRecords();
