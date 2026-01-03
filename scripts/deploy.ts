import hre from "hardhat";

async function main() {
  console.log("Starting deployment...");

  const [deployer] = await hre.viem.getWalletClients();
  console.log(`Deploying contracts with the account: ${deployer.account.address}`);

  const mUSDT = "0x83BDe9dF64af5e475DB44ba21C1dF25e19A0cf9a"

  // Deploy the contract
  // const mUSDT = await hre.viem.deployContract("mUSDT");

  // console.log(`mUSDT deployed to: ${mUSDT.address}`);

  const tippingEscrow = await hre.viem.deployContract("TippingEscrow", [
    mUSDT,
  ]);
  console.log(`TippingEscrow deployed to: ${tippingEscrow.address}`);

  // Wait for 30 seconds to ensure Etherscan indexes the deployment
  console.log("Waiting for 30 seconds before verification...");
  await new Promise((resolve) => setTimeout(resolve, 30000));

  // Verify the mUSDT contract
  // console.log("Verifying mUSDT on Etherscan...");
  // try {
  //   await hre.run("verify:verify", {
  //     address: mUSDT.address,
  //     constructorArguments: [],
  //   });
  //   console.log("mUSDT verified successfully");
  // } catch (error) {
  //   console.error("mUSDT verification failed:", error);
  // }

  // Verify the TippingEscrow contract
  console.log("Verifying TippingEscrow on Etherscan...");
  try {
    await hre.run("verify:verify", {
      address: tippingEscrow.address,
      constructorArguments: [mUSDT],
    });
    console.log("TippingEscrow verified successfully");
  } catch (error) {
    console.error("TippingEscrow verification failed:", error);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
