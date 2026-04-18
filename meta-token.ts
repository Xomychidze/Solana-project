import { Connection, Keypair, PublicKey } from '@solana/web3.js';
import { Metaplex, keypairIdentity, toMetaplexFile } from '@metaplex-foundation/js';
import * as dotenv from "dotenv";
import bs58 from "bs58";

dotenv.config();

const connection = new Connection("https://api.devnet.solana.com", "confirmed");
const privateKey = process.env.SECRET_KEY?.trim();
if (!privateKey) throw new Error("SECRET_KEY не задан");

const mint = process.env.MINT?.trim();
if (!mint) throw new Error("MINT не задан");

const payer = Keypair.fromSecretKey(bs58.decode(privateKey));
const metaplex = Metaplex.make(connection).use(keypairIdentity(payer));

const mintPublicKey = new PublicKey(mint);

// ── Создаём метаданные для уже существующего токена ──
// createSft = "create Semi-Fungible Token" — именно для SPL токенов
const nft = await metaplex.nfts().findByMint({ mintAddress: mintPublicKey });

await metaplex.nfts().update({
  nftOrSft: nft,
  name: "Nurik Coin",
  symbol: "NUR",
  uri: "https://gist.githubusercontent.com/.../nurik-coin.json", // ← твой raw gist
});

console.log("✅ URI обновлён");

console.log("✅ Метаданные созданы!");
console.log("Mint:", nft.address.toBase58());
console.log("Metadata PDA:", nft.metadataAddress.toBase58());
console.log("Explorer:", `https://explorer.solana.com/address/${mint}?cluster=devnet`);