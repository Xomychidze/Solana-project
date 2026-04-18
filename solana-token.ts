import {
  Connection,
  Keypair,
  clusterApiUrl,
  LAMPORTS_PER_SOL,
  PublicKey,
} from "@solana/web3.js";
import {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  transfer,
  burn,
  getAccount,
  getMint,
} from "@solana/spl-token";
import * as dotenv from "dotenv";
import bs58 from "bs58";

dotenv.config();

// ─── 1. ПОДКЛЮЧЕНИЕ К DEVNET ───────────────────────────
const connection = new Connection(clusterApiUrl("devnet"), "confirmed");

// ─── 2. ПОДГРУЗКА КОШЕЛЬКА ────────────────────────────
const privateKey = process.env.SECRET_KEY;
if (!privateKey) throw new Error("SECRET_KEY не задан в .env");

const payer = Keypair.fromSecretKey(bs58.decode(privateKey));
console.log("Наш адрес:", payer.publicKey.toBase58());

// ─── 3. AIRDROP (если баланс низкий) ──────────────────
// ─── 3. AIRDROP (если баланс низкий) ──────────────────
async function getSol(payer: Keypair, amountSOL = 2) {
  try {
    console.log(`💸 Запрашиваем ${amountSOL} SOL...`);
    const sig = await connection.requestAirdrop(
      payer.publicKey,
      amountSOL * LAMPORTS_PER_SOL
    );
    await connection.confirmTransaction(sig);
    console.log("✅ SOL получены через airdrop");
  } catch (err: unknown) {
    // Проверяем тип ошибки
    if (err instanceof Error) {
      if (err.message.includes("429")) {
        console.warn(
          "⚠ Лимит airdrop превышен или фаусет пуст. Продолжаем с текущим балансом."
        );
      } else {
        throw err;
      }
    } else {
      console.error("Неизвестная ошибка при airdrop:", err);
    }
  }
}
const balance = await connection.getBalance(payer.publicKey);
if (balance < 0.5 * LAMPORTS_PER_SOL) {
  await getSol(payer);
} else {
  console.log(`💰 Баланс достаточен: ${balance / LAMPORTS_PER_SOL} SOL`);
}

// ─── 4. СОЗДАЁМ MINT (MYCOIN) ──────────────────────────
const mintKey = process.env.MINT?.trim();
if (!mintKey) throw new Error("MINT не задан");
const mint = new PublicKey(mintKey); 


console.log("✅ Mint создан:", mint);
console.log("Explorer:", `https://explorer.solana.com/address/${mint.toBase58()}?cluster=devnet`);

// ─── 5. СОЗДАЁМ ATA ДЛЯ СЕБЯ ──────────────────────────
const myATA = await getOrCreateAssociatedTokenAccount(
  connection,
  payer,
  mint,
  payer.publicKey
);

console.log("Мой ATA:", myATA.address.toBase58());

// ─── 6. МИНТИМ 1000 ТОКЕНОВ ───────────────────────────
await mintTo(
  connection,
  payer,
  mint,
  myATA.address,
  payer,           // mintAuthority подписывает
  1000 * 10 ** 6  // 1000 токенов с учётом 6 decimals
);

let myAccount = await getAccount(connection, myATA.address);
console.log("Баланс MYCOIN:", Number(myAccount.amount) / 10 ** 6); // 1000

// ─── 7. ПЕРЕВОД СОСЕДУ ────────────────────────────────
const recipientArg = process.env.RECIPIENT;
const recipient = recipientArg
  ? new PublicKey(recipientArg)
  : Keypair.generate().publicKey;

console.log("📭 Recipient:", recipient.toBase58());

const neighborATA = await getOrCreateAssociatedTokenAccount(
  connection,
  payer,
  mint,
  recipient
);

await transfer(
  connection,
  payer,
  myATA.address,
  neighborATA.address,
  payer,
  100 * 10 ** 6 // 100 токенов
);

console.log("✅ Отправили 100 MYCOIN соседу");

// ─── 8. СЖИГАЕМ 50 ТОКЕНОВ ───────────────────────────
await burn(
  connection,
  payer,
  myATA.address,
  mint,
  payer,
  50 * 10 ** 6 // 50 токенов
);

console.log("🔥 Сожгли 50 MYCOIN");

// ─── 9. ФИНАЛЬНЫЕ БАЛАНСЫ ─────────────────────────────
myAccount = await getAccount(connection, myATA.address);
console.log("Итоговый баланс:", Number(myAccount.amount) / 10 ** 6); // 850

const mintInfo = await getMint(connection, mint);
console.log("Общий supply:", Number(mintInfo.supply) / 10 ** 6); // 950