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

const recipientArg = process.env.RECIPIENT;
const recipient = recipientArg
  ? new PublicKey(recipientArg)
  : Keypair.generate().publicKey;

console.log("📭 Recipient:", recipient.toBase58());


// ─── 4. СОЗДАЁМ MINT (MYCOIN) ──────────────────────────
const mintKey = process.env.MINT?.trim();
if (!mintKey) throw new Error("MINT не задан");
const mint = new PublicKey(mintKey); 

const myATA = await getOrCreateAssociatedTokenAccount(
  connection,
  payer,
  mint,
  payer.publicKey
);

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
  100 * 10 ** 6 
);

console.log("✅ Отправили 100 MYCOIN соседу");

let myAccount = await getAccount(connection, myATA.address);

await burn(
  connection,
  payer,
  myATA.address,
  mint,
  payer,
  50 * 10 ** 6 
);

console.log("🔥 Сожгли 50 MYCOIN");

myAccount = await getAccount(connection, myATA.address);
console.log("Итоговый баланс:", Number(myAccount.amount) / 10 ** 6); 

const mintInfo = await getMint(connection, mint);
console.log("Общий supply:", Number(mintInfo.supply) / 10 ** 6); 