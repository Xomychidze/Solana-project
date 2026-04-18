import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
  PublicKey,
} from "@solana/web3.js";
import { Buffer } from "buffer";
import * as dotenv from "dotenv";
import bs58 from "bs58";

dotenv.config();

const connection = new Connection("https://api.devnet.solana.com", "confirmed");

const privateKey = process.env.SECRET_KEY;
if (!privateKey) throw new Error("SECRET_KEY не задан в .env");
const sender = Keypair.fromSecretKey(bs58.decode(privateKey));

console.log("📬 Sender:", sender.publicKey.toBase58());

async function getBalance(pubkey: PublicKey): Promise<number> {
  const lamports = await connection.getBalance(pubkey);
  return lamports / LAMPORTS_PER_SOL;
}

async function airdrop(keypair: Keypair, sol: number): Promise<void> {
  console.log(`\n💧 Airdrop ${sol} SOL...`);
  const sig = await connection.requestAirdrop(
    keypair.publicKey,
    sol * LAMPORTS_PER_SOL
  );
  await connection.confirmTransaction(sig);
  const balance = await getBalance(keypair.publicKey);
  console.log(`✅ Done! Balance: ${balance} SOL`);
}

const MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"
);

function createMemoInstruction(message: string): TransactionInstruction {
  return new TransactionInstruction({
    keys: [],
    programId: MEMO_PROGRAM_ID,
    data: Buffer.from(message, "utf-8"),
  });
}

async function sendWithMemo(
  sender: Keypair,
  recipient: PublicKey,
  solAmount: number,
  memo: string
): Promise<void> {
  console.log(`\n🚀 Sending ${solAmount} SOL to ${recipient.toBase58()}`);
  console.log(`📝 Memo: "${memo}"`);

  const transaction = new Transaction();
  transaction.add(
    SystemProgram.transfer({
      fromPubkey: sender.publicKey,
      toPubkey: recipient,
      lamports: solAmount * LAMPORTS_PER_SOL,
    })
  );
  transaction.add(createMemoInstruction(memo));

  const signature = await sendAndConfirmTransaction(connection, transaction, [
    sender,
  ]);

  const txInfo = await connection.getTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });

  console.log("\n─────────────────────────────────────");
  console.log("✅ Transaction confirmed!");
  console.log("📋 Signature:", signature);
  console.log("🔢 Slot:     ", txInfo?.slot ?? "unknown");
  console.log("🔗 Explorer: ", `https://explorer.solana.com/tx/${signature}?cluster=devnet`);
  console.log("─────────────────────────────────────");
}

async function main() {
  const recipientArg = process.argv[2] || process.env.RECIPIENT;

const recipient = recipientArg
  ? new PublicKey(recipientArg)
  : Keypair.generate().publicKey;

  console.log("📭 Recipient:", recipient.toBase58());

  // await airdrop(sender, 1); ← убираем, баланс уже есть

  const balanceBefore = await getBalance(sender.publicKey);
  console.log(`\n💰 Balance before: ${balanceBefore} SOL`);

  await sendWithMemo(sender, recipient, 4, "Hello Solana");

  const balanceAfter = await getBalance(sender.publicKey);
  console.log(`💰 Balance after:  ${balanceAfter} SOL`);
}


main().catch(console.error);