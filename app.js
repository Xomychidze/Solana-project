// ═══════════════════════════════════════════════════════════════════
// app.js — Solana dApp logic
// Flow: клик → wallet → approve → RPC → tx build → sign → signature
// ═══════════════════════════════════════════════════════════════════

// ─────────────────────────────────────────────────────────────────
// STEP 0. НАСТРОЙКА RPC-СОЕДИНЕНИЯ
//
// Connection — HTTP-клиент к Solana-ноде (JSON-RPC под капотом).
// clusterApiUrl('devnet') → https://api.devnet.solana.com
//
// На продакшне заменяй на приватный RPC:
//   new Connection('https://rpc.helius.xyz/?api-key=...')
//
// Commitment 'confirmed' — ждём подтверждения 2/3 стейка.
// Варианты: 'processed' (быстро, но может откатиться) | 'finalized' (медленно, необратимо)
// ─────────────────────────────────────────────────────────────────
const {
  Connection,
  PublicKey,
  Transaction,
  SystemProgram,
  LAMPORTS_PER_SOL,
  clusterApiUrl,
} = solanaWeb3;

const NETWORK    = 'devnet';
const EXPLORER   = 'https://explorer.solana.com';
const connection = new Connection(clusterApiUrl(NETWORK), 'confirmed');

// Глобальное состояние
let walletPublicKey = null;

// ─────────────────────────────────────────────────────────────────
// УТИЛИТЫ
// ─────────────────────────────────────────────────────────────────

/** Добавляет строку в визуальный лог */
function log(msg, type = '') {
  const el   = document.getElementById('log');
  const ts   = new Date().toLocaleTimeString('ru', { hour12: false });
  const line = document.createElement('div');
  line.className = `log-line ${type}`;
  line.innerHTML = `<span class="ts">${ts}</span><span class="msg">${msg}</span>`;
  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

function setFlow(step) {
  ['f-click', 'f-wallet', 'f-approve', 'f-rpc', 'f-tx', 'f-sign', 'f-sig']
    .forEach(id => document.getElementById(id).classList.remove('active'));
  if (step) document.getElementById(step).classList.add('active');
}

/** Подсвечивает активную карточку */
function litCard(id) {
  document.querySelectorAll('.card').forEach(c => c.classList.remove('lit'));
  document.getElementById(id)?.classList.add('lit');
}

/** Включает/выключает кнопки после подключения/отключения */
function setConnectedUI(connected) {
  document.getElementById('btn-connect').disabled    =  connected;
  document.getElementById('btn-disconnect').disabled = !connected;
  document.getElementById('btn-balance').disabled    = !connected;
  document.getElementById('btn-airdrop').disabled    = !connected;
  document.getElementById('btn-send').disabled       = !connected;
}

// ─────────────────────────────────────────────────────────────────
// STEP 1. CONNECT WALLET
//
// window.solana — инжектируется расширением Phantom.
// .connect() открывает popup → пользователь нажимает "Connect"
//           → возвращает { publicKey: PublicKey }
//
// Приватный ключ ты никогда не видишь — он остаётся в кошельке.
// ─────────────────────────────────────────────────────────────────
async function connectWallet() {
  setFlow('f-click');
  litCard('card-connect');

  if (!window.solana) {
    log('❌ Phantom не найден. Установи расширение: phantom.app', 'err');
    alert('Установи Phantom: https://phantom.app');
    return;
  }

  try {
    log('🔌 Запрашиваем подключение к Phantom...', 'warn');
    setFlow('f-wallet');

    // onlyIfTrusted: false → всегда показывать popup
    const resp = await window.solana.connect({ onlyIfTrusted: false });

    setFlow('f-approve'); // пользователь нажал "Connect" в кошельке
    walletPublicKey = resp.publicKey;

    log(`✅ Подключён: ${walletPublicKey.toString()}`, 'ok');

    document.getElementById('val-address').textContent    = walletPublicKey.toString();
    document.getElementById('row-address').style.display  = '';
    setConnectedUI(true);

    await getBalance();

    // Реагируем на отключение из расширения
    window.solana.on('disconnect', () => {
      log('⚡ Кошелёк отключён из расширения', 'warn');
      resetState();
    });

  } catch (err) {
    if (err.code === 4001) {
      log('⚠️ Пользователь отклонил подключение', 'warn');
    } else {
      log(`❌ Ошибка: ${err.message}`, 'err');
    }
    setFlow(null);
  }
}

async function disconnectWallet() {
  await window.solana?.disconnect();
  resetState();
  log('👋 Отключено', 'warn');
}

function resetState() {
  walletPublicKey = null;
  document.getElementById('val-address').textContent    = '—';
  document.getElementById('row-address').style.display  = 'none';
  document.getElementById('val-balance').innerHTML      = '—<span>SOL</span>';
  document.getElementById('tx-result').style.display    = 'none';
  setConnectedUI(false);
  setFlow(null);
}

// ─────────────────────────────────────────────────────────────────
// STEP 2. GET BALANCE
//
// getBalance(publicKey) → JSON-RPC вызов getBalance.
// Возвращает количество lamports (целое число).
// 1 SOL = 1_000_000_000 lamports (LAMPORTS_PER_SOL)
// ─────────────────────────────────────────────────────────────────
async function getBalance() {
  if (!walletPublicKey) return;

  litCard('card-balance');
  setFlow('f-rpc');

  try {
    log('💰 Запрашиваем баланс через RPC...', 'warn');

    const lamports = await connection.getBalance(walletPublicKey);
    const sol      = (lamports / LAMPORTS_PER_SOL).toFixed(4);

    document.getElementById('val-balance').innerHTML = `${sol}<span>SOL</span>`;
    log(`💰 Баланс: ${sol} SOL (${lamports} lamports)`, 'ok');

    if (sol < 0.01) {
      log('⚠️ Мало SOL. Нажми "Airdrop 1 SOL" для пополнения', 'warn');
    }
  } catch (err) {
    log(`❌ getBalance ошибка: ${err.message}`, 'err');
  }
}

// ─────────────────────────────────────────────────────────────────
// AIRDROP (только Devnet / Testnet)
//
// requestAirdrop(pubkey, lamports) → просит ноду выдать бесплатные SOL.
// На Mainnet этого метода нет.
// ─────────────────────────────────────────────────────────────────
async function requestAirdrop() {
  if (!walletPublicKey) return;

  const btn = document.getElementById('btn-airdrop');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Ждём...';

  try {
    log('🪂 Запрашиваем airdrop 1 SOL...', 'warn');

    const sig = await connection.requestAirdrop(walletPublicKey, LAMPORTS_PER_SOL);
    log('🪂 Airdrop отправлен, ожидаем подтверждения...', 'warn');

    const latestBlockhash = await connection.getLatestBlockhash();
    await connection.confirmTransaction({ signature: sig, ...latestBlockhash });

    log(`✅ Airdrop подтверждён! sig: ${sig.slice(0, 20)}...`, 'ok');
    await getBalance();
  } catch (err) {
    log(`❌ Airdrop ошибка: ${err.message}`, 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = '◎ Airdrop 1 SOL (devnet)';
  }
}

// ─────────────────────────────────────────────────────────────────
// STEP 3. SEND SOL — ПОЛНЫЙ FLOW ТРАНЗАКЦИИ
//
// 3.1  клик             → пользователь нажал кнопку
// 3.2  getLatestBlockhash → получаем blockhash (нонс, защита от replay)
// 3.3  new Transaction   → строим объект транзакции
// 3.4  .add(SystemProgram.transfer) → добавляем инструкцию перевода
// 3.5  signTransaction   → Phantom подписывает (popup "Approve")
// 3.6  sendRawTransaction → отправляем подписанную tx на ноду
// 3.7  confirmTransaction → ждём подтверждения сети
// 3.8  signature          → txid для explorer
// ─────────────────────────────────────────────────────────────────
async function sendSOL() {
  if (!walletPublicKey) return;

  const recipientStr = document.getElementById('inp-recipient').value.trim();
  const btn          = document.getElementById('btn-send');

  // Валидируем адрес получателя
  let recipient;
  try {
    recipient = new PublicKey(recipientStr);
  } catch {
    log('❌ Неверный адрес получателя', 'err');
    return;
  }

  if (recipient.equals(walletPublicKey)) {
    log('⚠️ Нельзя отправить самому себе', 'warn');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Подготовка...';

  try {
    // ── 3.1 Клик зафиксирован ──────────────────────────────────
    setFlow('f-click');
    litCard('card-send');
    log('▶ Начинаем отправку 0.01 SOL...', 'warn');

    // ── 3.2 Получаем свежий blockhash ──────────────────────────
    // Каждая транзакция должна содержать recentBlockhash.
    // Это защита от replay-атак: одна tx не может быть отправлена дважды.
    // Blockhash "протухает" через ~150 блоков (≈60–90 секунд).
    // lastValidBlockHeight — граница, до которой tx действительна.
    setFlow('f-rpc');
    log('🔗 Получаем последний blockhash...', '');
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
    log(`🔗 Blockhash: ${blockhash.slice(0, 16)}...`, '');

    // ── 3.3 + 3.4 Строим транзакцию с инструкцией ──────────────
    // Transaction — контейнер для инструкций.
    // SystemProgram — встроенная программа (смарт-контракт) Solana
    //   для системных операций: transfer, createAccount, allocate и т.д.
    //
    // В одну транзакцию можно добавить несколько .add(...) —
    //   все инструкции выполнятся атомарно.
    //
    // feePayer — кто платит комиссию сети (~0.000005 SOL).
    setFlow('f-tx');
    const LAMPORTS = 0.01 * LAMPORTS_PER_SOL; // 10_000_000 lamports

    const transaction = new Transaction({
      recentBlockhash: blockhash,
      feePayer:        walletPublicKey,
    }).add(
      SystemProgram.transfer({
        fromPubkey: walletPublicKey,
        toPubkey:   recipient,
        lamports:   LAMPORTS,
      })
    );

    log(`📝 Транзакция построена: ${LAMPORTS} lamports → ${recipientStr.slice(0, 12)}...`, '');

    // ── 3.5 Подпись транзакции в кошельке ──────────────────────
    // signTransaction() — открывает Phantom popup "Approve Transaction"
    // с деталями (сумма, получатель, fee).
    // Пользователь нажимает "Approve" → кошелёк подписывает приватным ключом.
    //
    // Важно: signTransaction только ПОДПИСЫВАЕТ, не отправляет!
    // Альтернатива: signAndSendTransaction() — всё в одном вызове.
    setFlow('f-wallet');
    btn.innerHTML = '<span class="spinner"></span> Подписываем...';
    log('✍️  Открываем Phantom для подтверждения...', 'warn');

    const signedTransaction = await window.solana.signTransaction(transaction);

    setFlow('f-approve');
    log('✅ Пользователь подтвердил. Транзакция подписана.', 'ok');

    // ── 3.6 Сериализация и отправка на RPC ─────────────────────
    // serialize() → превращает Transaction в бинарный Buffer.
    // sendRawTransaction() → POST бинарных данных на RPC-ноду.
    //
    // skipPreflight: false (по умолчанию) — нода симулирует tx перед
    //   отправкой. Если симуляция упадёт — получим ошибку сразу,
    //   без трат на комиссию.
    setFlow('f-rpc');
    btn.innerHTML = '<span class="spinner"></span> Отправляем...';
    log('📡 Отправляем транзакцию на Devnet RPC...', '');

    const rawTx     = signedTransaction.serialize();
    const signature = await connection.sendRawTransaction(rawTx, {
      skipPreflight:       false,
      preflightCommitment: 'confirmed',
    });

    setFlow('f-sign');
    log(`📡 Транзакция принята нодой. sig: ${signature.slice(0, 20)}...`, 'ok');

    // ── 3.7 Ожидание подтверждения ─────────────────────────────
    // confirmTransaction() ждёт пока сеть подтвердит tx.
    //
    // Стратегия blockhash надёжнее, чем просто ждать по signature:
    //   { signature, blockhash, lastValidBlockHeight }
    //
    // Если tx не подтвердится до lastValidBlockHeight — бросит ошибку.
    //
    // Commitment уровни:
    //   'processed'  → нода приняла (быстро, может откатиться)
    //   'confirmed'  → 2/3 стейка подтвердило (~400ms на Solana!)
    //   'finalized'  → необратимо (~32 блока ≈ 13 сек)
    btn.innerHTML = '<span class="spinner"></span> Подтверждаем...';
    log('⏳ Ждём подтверждения от сети...', '');

    const result = await connection.confirmTransaction({
      signature,
      blockhash,
      lastValidBlockHeight,
    });

    if (result.value.err) {
      throw new Error(`Транзакция упала: ${JSON.stringify(result.value.err)}`);
    }

    // ── 3.8 Готово! Показываем результат ───────────────────────
    setFlow('f-sig');
    log(`🎉 Подтверждено! Signature: ${signature}`, 'ok');

    const explorerUrl = `${EXPLORER}/tx/${signature}?cluster=${NETWORK}`;
    document.getElementById('val-sig').textContent      = signature;
    document.getElementById('val-explorer').href        = explorerUrl;
    document.getElementById('val-explorer').textContent = `explorer.solana.com/tx/${signature.slice(0, 20)}...`;
    document.getElementById('tx-result').style.display  = '';

    log(`🔗 Explorer: ${explorerUrl}`, 'ok');
    await getBalance();

  } catch (err) {
    // Частые ошибки:
    //   4001                         → пользователь отклонил подпись
    //   "insufficient funds"         → не хватает SOL (баланс + fee)
    //   "Transaction was not confirmed" → истёк blockhash (>90 сек)
    if (err.code === 4001) {
      log('⚠️ Пользователь отклонил подпись', 'warn');
    } else {
      log(`❌ Ошибка: ${err.message}`, 'err');
    }
    setFlow(null);
  } finally {
    btn.disabled = false;
    btn.textContent = '▶ Send 0.01 SOL';
  }
}

// ─────────────────────────────────────────────────────────────────
// АВТОПОДКЛЮЧЕНИЕ при загрузке страницы
//
// onlyIfTrusted: true → подключится без popup если уже авторизован.
// Хорошая практика: восстанавливать сессию при перезагрузке.
// ─────────────────────────────────────────────────────────────────
window.addEventListener('load', async () => {
  log(`🌐 Solana dApp загружен. Сеть: ${NETWORK}`, '');
  log('💡 Нажми "Connect Wallet" для начала', '');

  if (window.solana?.isPhantom) {
    log('👻 Phantom обнаружен в браузере', 'ok');
    try {
      const resp = await window.solana.connect({ onlyIfTrusted: true });
      if (resp.publicKey) {
        walletPublicKey = resp.publicKey;
        log(`🔄 Авто-подключение: ${walletPublicKey.toString()}`, 'ok');
        document.getElementById('val-address').textContent   = walletPublicKey.toString();
        document.getElementById('row-address').style.display = '';
        setConnectedUI(true);
        await getBalance();
      }
    } catch { /* ещё не авторизован — ок, ждём клика */ }
  } else {
    log('⚠️ Phantom не найден. Установи на phantom.app', 'warn');
  }
});



