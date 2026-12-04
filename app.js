// ===== バイト家計簿：動きの部分 =====

// localStorage に保存するときの名前（キー）
const RECORDS_KEY = 'records';
const SETTINGS_KEY = 'settings';

// 種類ごとの表示のしかた
const TYPE_LABELS = {
  income: '収入',
  expense: '支出',
  saving: '貯金'
};

// ホームの「最近の記録」に出す件数
const RECENT_COUNT = 3;

// 曜日の名前（日曜始まり）
const WEEKDAY_NAMES = ['日', '月', '火', '水', '木', '金', '土'];

// カレンダーのマスの金額が、この文字数をこえたら文字を小さくする（例："+12,000" は7文字）
const CAL_LONG_TEXT = 7;

// いま選ばれている種類（最初は「収入」）
let selectedType = 'income';

// 記録の一覧（ページを開いたときに localStorage から読み込む）
let records = loadRecords();

// 目標の設定（まだ保存されていなければ null）
let settings = loadSettings();

// カレンダーで表示している年と月（月は 0＝1月 〜 11＝12月）、選んでいる日付
// 最初は今月・今日にする
const startDate = new Date();
let calYear = startDate.getFullYear();
let calMonth = startDate.getMonth();
let selectedDate = getTodayString();

// ===== 画面の部品を取り出しておく =====
const tabButtons = document.querySelectorAll('.tab-btn');
const screens = document.querySelectorAll('.screen');

// 記録タブの部品
const recordForm = document.getElementById('record-form');
const inputDate = document.getElementById('input-date');
const inputAmount = document.getElementById('input-amount');
const inputMemo = document.getElementById('input-memo');
const typeButtons = document.querySelectorAll('.type-btn');
const errorMessage = document.getElementById('error-message');
const recordList = document.getElementById('record-list');
const emptyMessage = document.getElementById('empty-message');

// ホームタブの部品
const monthTitle = document.getElementById('month-title');
const totalsMonth = document.getElementById('totals-month');
const totalsAll = document.getElementById('totals-all');
const recentList = document.getElementById('recent-list');
const recentEmptyMessage = document.getElementById('recent-empty-message');
const fabAdd = document.getElementById('fab-add');
const goalCard = document.getElementById('goal-card');

// 目標タブの部品
const settingsForm = document.getElementById('settings-form');
const inputGoal = document.getElementById('input-goal');
const inputWage = document.getElementById('input-wage');
const inputInitial = document.getElementById('input-initial');
const settingsError = document.getElementById('settings-error');
const settingsSuccess = document.getElementById('settings-success');

// カレンダータブの部品
const calMonthLabel = document.getElementById('cal-month');
const calGrid = document.getElementById('cal-grid');
const calPrev = document.getElementById('cal-prev');
const calNext = document.getElementById('cal-next');
const dayTitle = document.getElementById('day-title');
const dayList = document.getElementById('day-list');
const dayEmptyMessage = document.getElementById('day-empty-message');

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

// localStorage から目標の設定を読み込む（なければ null）
function loadSettings() {
  const saved = localStorage.getItem(SETTINGS_KEY);
  if (!saved) {
    return null;
  }
  try {
    const parsed = JSON.parse(saved);
    // 3つの値がそろっていて、正しい数になっているときだけ使う
    const isValid = parsed
      && Number.isInteger(parsed.goalAmount) && parsed.goalAmount >= 1
      && Number.isInteger(parsed.hourlyWage) && parsed.hourlyWage >= 1
      && Number.isInteger(parsed.initialSavings) && parsed.initialSavings >= 0;
    return isValid ? parsed : null;
  } catch (error) {
    return null;
  }
}

// localStorage に目標の設定を保存する
function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

// ===== 便利な関数 =====

// 年・月（0〜11）・日から「YYYY-MM-DD」の形の文字を作る
function toDateString(year, monthIndex, day) {
  const month = String(monthIndex + 1).padStart(2, '0');
  const dayText = String(day).padStart(2, '0');
  return `${year}-${month}-${dayText}`;
}

// 今日の日付を「YYYY-MM-DD」の形で返す（日本時間など、端末の時刻で計算）
function getTodayString() {
  const now = new Date();
  return toDateString(now.getFullYear(), now.getMonth(), now.getDate());
}

// 数字に3桁ごとのカンマを入れる（例：52000 → "52,000"）
// マイナスのときは、記号を「−」にそろえる（例：-1000 → "−1,000"）
function formatNumber(amount) {
  if (amount < 0) {
    return `−${(-amount).toLocaleString('ja-JP')}`;
  }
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

// 記録を並べ替えたものを返す
// 並び順：新しい日付が上。同じ日付なら後から追加したもの（idが大きい）が上
function getSortedRecords() {
  return [...records].sort((a, b) => {
    if (a.date !== b.date) {
      return a.date < b.date ? 1 : -1;
    }
    return Number(b.id) - Number(a.id);
  });
}

// ===== 合計の計算 =====

// 渡された記録の、収入・支出・貯金の合計と「使えるお金」を計算する
// 使えるお金 = 収入合計 − 支出合計 − 貯金合計
function calcTotals(list) {
  let income = 0;
  let expense = 0;
  let saving = 0;

  list.forEach((record) => {
    if (record.type === 'income') {
      income += record.amount;
    } else if (record.type === 'expense') {
      expense += record.amount;
    } else if (record.type === 'saving') {
      saving += record.amount;
    }
  });

  return {
    income: income,
    expense: expense,
    saving: saving,
    available: income - expense - saving
  };
}

// ===== 貯金目標の計算 =====

// 目標まであと何時間かなどを計算する
// 現在の貯金額 = 最初の貯金額 ＋「貯金」記録の合計（全期間）
// 必要労働時間 = （目標金額 − 現在の貯金額）÷ 時給（小数は切り上げ）
function calcGoal(currentSettings) {
  const savingTotal = calcTotals(records).saving;
  const currentSavings = currentSettings.initialSavings + savingTotal;
  const remaining = currentSettings.goalAmount - currentSavings;
  const isAchieved = remaining <= 0;
  const hours = isAchieved ? 0 : Math.ceil(remaining / currentSettings.hourlyWage);
  // 進み具合（0〜1）。目標を超えても1までにする
  const progress = Math.min(currentSavings / currentSettings.goalAmount, 1);

  return {
    currentSavings: currentSavings,
    remaining: remaining,
    isAchieved: isAchieved,
    hours: hours,
    progress: progress
  };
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
  // ホームとカレンダーを開いたときは表示を最新にする（日付が変わった場合にも対応）
  if (screenId === 'screen-home') {
    renderHome();
  }
  if (screenId === 'screen-calendar') {
    renderCalendar();
  }
  // 画面のいちばん上に戻す
  window.scrollTo(0, 0);
}

tabButtons.forEach((button) => {
  button.addEventListener('click', () => {
    showScreen(button.dataset.screen);
  });
});

// ホームの「＋」ボタン：記録タブへ移動して、金額の入力欄にカーソルを置く
fabAdd.addEventListener('click', () => {
  showScreen('screen-records');
  inputAmount.focus();
});

// ===== カレンダーの月の切り替え =====

// step が -1 なら前の月、+1 なら次の月へ
function changeMonth(step) {
  // Date に任せると、12月の次は翌年1月、1月の前は前年12月に自動でなる
  const moved = new Date(calYear, calMonth + step, 1);
  calYear = moved.getFullYear();
  calMonth = moved.getMonth();

  // 選ぶ日：その月が今月なら今日、ほかの月なら1日
  const now = new Date();
  const isThisMonth = calYear === now.getFullYear() && calMonth === now.getMonth();
  selectedDate = isThisMonth ? getTodayString() : toDateString(calYear, calMonth, 1);

  renderCalendar();
}

calPrev.addEventListener('click', () => {
  changeMonth(-1);
});

calNext.addEventListener('click', () => {
  changeMonth(1);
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
  renderAll();

  // 次の入力のために金額とメモを空にする（日付と種類はそのまま）
  inputAmount.value = '';
  inputMemo.value = '';
});

// ===== 目標の設定の保存 =====

// 目標タブの入力欄に、保存されている値を入れる
function fillSettingsForm() {
  if (settings) {
    inputGoal.value = settings.goalAmount;
    inputWage.value = settings.hourlyWage;
    inputInitial.value = settings.initialSavings;
  }
}

settingsForm.addEventListener('submit', (event) => {
  event.preventDefault();
  settingsSuccess.textContent = '';

  const goalText = inputGoal.value.trim();
  const wageText = inputWage.value.trim();
  const initialText = inputInitial.value.trim();
  const goalAmount = Number(goalText);
  const hourlyWage = Number(wageText);
  // 最初の貯金額は空なら0円とみなす
  const initialSavings = initialText === '' ? 0 : Number(initialText);

  // 入力のチェック
  if (goalText === '' || !Number.isInteger(goalAmount) || goalAmount < 1) {
    settingsError.textContent = '貯金目標金額は1円以上の整数で入力してください';
    return;
  }
  if (wageText === '' || !Number.isInteger(hourlyWage) || hourlyWage < 1) {
    settingsError.textContent = '時給は1円以上の整数で入力してください';
    return;
  }
  if (!Number.isInteger(initialSavings) || initialSavings < 0) {
    settingsError.textContent = '最初の貯金額は0円以上の整数で入力してください';
    return;
  }

  settingsError.textContent = '';

  // CLAUDE.md「2-4. データの形」のとおりの形で保存する
  settings = {
    goalAmount: goalAmount,
    hourlyWage: hourlyWage,
    initialSavings: initialSavings
  };
  saveSettings();
  fillSettingsForm();
  renderHome();

  settingsSuccess.textContent = '保存しました';
});

// ===== 記録の削除 =====

function deleteRecord(id) {
  records = records.filter((record) => record.id !== id);
  saveRecords();
  renderAll();
}

// ===== 表示を作る =====

// 記録1件分の行（li）を作る
// withDelete が true のときだけ削除ボタンを付ける（ホームの最近の記録には付けない）
// showDate が false のときは日付を出さない（カレンダーの「その日の記録」では日付が見出しにあるため）
function createRecordItem(record, withDelete, showDate = true) {
  const item = document.createElement('li');
  item.className = 'record-item';

  if (showDate) {
    const dateEl = document.createElement('span');
    dateEl.className = 'record-date';
    dateEl.textContent = formatDate(record.date);
    item.appendChild(dateEl);
  }

  // メモが空のときは種類の名前を代わりに出す
  // （textContent を使うので、メモに記号が入っていても安全に表示される）
  const memoEl = document.createElement('span');
  memoEl.className = 'record-memo';
  memoEl.textContent = record.memo || TYPE_LABELS[record.type];

  const amountEl = document.createElement('span');
  amountEl.className = `record-amount ${record.type}`;
  amountEl.textContent = formatAmount(record);

  item.append(memoEl, amountEl);

  if (withDelete) {
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'delete-btn';
    deleteBtn.textContent = '削除';
    deleteBtn.addEventListener('click', () => {
      deleteRecord(record.id);
    });
    item.appendChild(deleteBtn);
  }

  return item;
}

// 合計の4つの欄（収入・支出・貯金・使えるお金）を作って、container に入れる
function renderTotals(container, totals) {
  const items = [
    { label: '収入', value: totals.income, className: 'income' },
    { label: '支出', value: totals.expense, className: 'expense' },
    { label: '貯金', value: totals.saving, className: 'saving' },
    { label: '使えるお金', value: totals.available, className: totals.available < 0 ? 'negative' : '' }
  ];

  container.innerHTML = '';

  items.forEach((item) => {
    const box = document.createElement('div');

    const labelEl = document.createElement('span');
    labelEl.className = 'total-label';
    labelEl.textContent = item.label;

    const valueEl = document.createElement('span');
    valueEl.className = `total-value ${item.className}`;
    valueEl.textContent = formatNumber(item.value);

    box.append(labelEl, valueEl);
    container.appendChild(box);
  });
}

// ホームの貯金目標カードを表示する
function renderGoalCard() {
  goalCard.innerHTML = '';

  const title = document.createElement('p');
  title.className = 'goal-card-title';
  title.textContent = '貯金目標';
  goalCard.appendChild(title);

  // まだ目標を設定していないとき
  if (!settings) {
    const message = document.createElement('p');
    message.className = 'goal-empty';
    message.textContent = '目標タブで設定してください';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'goal-link-btn';
    button.textContent = '目標を設定する';
    button.addEventListener('click', () => {
      showScreen('screen-goal');
    });

    goalCard.append(message, button);
    return;
  }

  const goal = calcGoal(settings);

  if (goal.isAchieved) {
    // すでに目標を達成しているとき
    const achieved = document.createElement('p');
    achieved.className = 'goal-achieved';
    achieved.textContent = '目標達成！';
    goalCard.appendChild(achieved);
  } else {
    // 「目標まで あと」「48 時間 : 62,000円」
    const lead = document.createElement('p');
    lead.className = 'goal-lead';
    lead.textContent = '目標まで あと';

    const main = document.createElement('p');
    main.className = 'goal-main';

    const hoursEl = document.createElement('span');
    hoursEl.className = 'goal-hours';
    hoursEl.textContent = formatNumber(goal.hours);

    const hoursUnit = document.createElement('span');
    hoursUnit.className = 'goal-hours-unit';
    hoursUnit.textContent = ' 時間';

    const remainingEl = document.createElement('span');
    remainingEl.className = 'goal-remaining';
    remainingEl.textContent = ` : ${formatNumber(goal.remaining)}円`;

    main.append(hoursEl, hoursUnit, remainingEl);
    goalCard.append(lead, main);
  }

  // 進み具合のバー
  const progress = document.createElement('div');
  progress.className = 'progress';
  const bar = document.createElement('div');
  bar.className = 'progress-bar';
  bar.style.width = `${goal.progress * 100}%`;
  progress.appendChild(bar);

  // 「現在の貯金 ○円」「目標 ○円」
  const footer = document.createElement('div');
  footer.className = 'goal-footer';
  const currentEl = document.createElement('span');
  currentEl.textContent = `現在の貯金 ${formatNumber(goal.currentSavings)}円`;
  const targetEl = document.createElement('span');
  targetEl.textContent = `目標 ${formatNumber(settings.goalAmount)}円`;
  footer.append(currentEl, targetEl);

  goalCard.append(progress, footer);
}

// 記録タブの一覧を表示する
function renderRecords() {
  const sorted = getSortedRecords();

  // いったん一覧を空にしてから作り直す
  recordList.innerHTML = '';
  sorted.forEach((record) => {
    recordList.appendChild(createRecordItem(record, true));
  });

  // 記録が0件のときだけ「まだ記録がありません」を出す
  emptyMessage.hidden = sorted.length > 0;
}

// ホームタブ（今月の合計・全期間の合計・最近の記録）を表示する
function renderHome() {
  const today = getTodayString();
  // 今月を「YYYY-MM」の形で取り出す（例："2026-12"）
  const thisMonth = today.slice(0, 7);
  const monthNumber = Number(today.slice(5, 7));

  renderGoalCard();

  monthTitle.textContent = `今月（${monthNumber}月）の合計`;

  // 今月分：日付が「今月」で始まる記録だけを使う
  const monthRecords = records.filter((record) => record.date.startsWith(thisMonth));
  renderTotals(totalsMonth, calcTotals(monthRecords));

  // 全期間：すべての記録を使う
  renderTotals(totalsAll, calcTotals(records));

  // 最近の記録：並べ替えた先頭の3件
  const recent = getSortedRecords().slice(0, RECENT_COUNT);
  recentList.innerHTML = '';
  recent.forEach((record) => {
    recentList.appendChild(createRecordItem(record, false));
  });
  recentEmptyMessage.hidden = recent.length > 0;
}

// カレンダー（月のマス）と、選んだ日の記録を表示する
function renderCalendar() {
  calMonthLabel.textContent = `${calYear}年${calMonth + 1}月`;

  // この月の日ごとの収入・支出の合計を先に計算しておく
  // 例：{ "2026-12-03": { income: 0, expense: 650 } }
  const monthPrefix = toDateString(calYear, calMonth, 1).slice(0, 7);
  const dailyTotals = {};
  records.forEach((record) => {
    if (!record.date.startsWith(monthPrefix)) {
      return;
    }
    if (!dailyTotals[record.date]) {
      dailyTotals[record.date] = { income: 0, expense: 0 };
    }
    if (record.type === 'income') {
      dailyTotals[record.date].income += record.amount;
    } else if (record.type === 'expense') {
      dailyTotals[record.date].expense += record.amount;
    }
  });

  calGrid.innerHTML = '';

  // 1日が何曜日か（0＝日曜）。その数だけ、前に空のマスを置く
  const firstWeekday = new Date(calYear, calMonth, 1).getDay();
  for (let i = 0; i < firstWeekday; i++) {
    calGrid.appendChild(document.createElement('div'));
  }

  // この月が何日まであるか（次の月の「0日」＝この月の最終日）
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const today = getTodayString();

  for (let day = 1; day <= daysInMonth; day++) {
    const dateString = toDateString(calYear, calMonth, day);
    const weekday = (firstWeekday + day - 1) % 7;

    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cal-day';
    if (weekday === 0) {
      cell.classList.add('sun');
    }
    if (weekday === 6) {
      cell.classList.add('sat');
    }
    if (dateString === today) {
      cell.classList.add('is-today');
    }
    if (dateString === selectedDate) {
      cell.classList.add('is-selected');
    }
    cell.dataset.date = dateString;

    const dateEl = document.createElement('span');
    dateEl.className = 'cal-date';
    dateEl.textContent = day;
    cell.appendChild(dateEl);

    // 収入・支出があれば、マスの中に小さく出す（貯金は出さない）
    const totals = dailyTotals[dateString];
    if (totals) {
      if (totals.income > 0) {
        cell.appendChild(createCalAmount(`+${formatNumber(totals.income)}`, 'income'));
      }
      if (totals.expense > 0) {
        cell.appendChild(createCalAmount(`−${formatNumber(totals.expense)}`, 'expense'));
      }
    }

    // マスを押したら、その日を選ぶ
    cell.addEventListener('click', () => {
      selectedDate = dateString;
      renderCalendar();
    });

    calGrid.appendChild(cell);
  }

  renderDayRecords();
}

// カレンダーのマスに入れる金額の部品を作る
function createCalAmount(text, type) {
  const el = document.createElement('span');
  el.className = `cal-amount ${type}`;
  if (text.length > CAL_LONG_TEXT) {
    el.classList.add('is-long');
  }
  el.textContent = text;
  return el;
}

// カレンダーで選んだ日の記録を表示する
function renderDayRecords() {
  const [year, month, day] = selectedDate.split('-').map(Number);
  const weekday = WEEKDAY_NAMES[new Date(year, month - 1, day).getDay()];
  dayTitle.textContent = `${month}月${day}日（${weekday}）の記録`;

  const dayRecords = getSortedRecords().filter((record) => record.date === selectedDate);

  dayList.innerHTML = '';
  dayRecords.forEach((record) => {
    dayList.appendChild(createRecordItem(record, true, false));
  });
  dayEmptyMessage.hidden = dayRecords.length > 0;
}

// 全部の表示をまとめて最新にする（追加・削除のあとに呼ぶ）
function renderAll() {
  renderRecords();
  renderHome();
  renderCalendar();
}

// ===== ページを開いたときの準備 =====
inputDate.value = getTodayString();
fillSettingsForm();
renderAll();
