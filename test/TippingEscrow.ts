import {
  time,
  loadFixture,
} from "@nomicfoundation/hardhat-toolbox-viem/network-helpers";
import { expect } from "chai";
import hre from "hardhat";
import { getAddress, parseUnits } from "viem";

describe("TippingEscrow", function () {
  // We define a fixture to reuse the same setup in every test.
  async function deployTippingEscrowFixture() {
    // Get the Wallet Clients
    const [sender, creator, otherAccount] = await hre.viem.getWalletClients();

    // Deploy mUSDT
    const mUSDT = await hre.viem.deployContract("mUSDT");

    // Deploy TippingEscrow
    const tippingEscrow = await hre.viem.deployContract("TippingEscrow", [
      mUSDT.address,
    ]);

    const publicClient = await hre.viem.getPublicClient();

    return {
      mUSDT,
      tippingEscrow,
      sender,
      creator,
      otherAccount,
      publicClient,
    };
  }

  describe("Deployment", function () {
    it("Should set the correct token address", async function () {
      const { tippingEscrow, mUSDT } = await loadFixture(
        deployTippingEscrowFixture
      );

      expect(await tippingEscrow.read.token()).to.equal(
        getAddress(mUSDT.address)
      );
    });
  });

  describe("Sending Tips", function () {
    it("Should allow a user to send a tip", async function () {
      const { tippingEscrow, mUSDT, sender, creator } = await loadFixture(
        deployTippingEscrowFixture
      );
      const amount = parseUnits("100", 6);

      // Mint and Approve
      await mUSDT.write.mint([sender.account.address, amount]);
      await mUSDT.write.approve([tippingEscrow.address, amount], {
        account: sender.account,
      });

      // Send Tip
      await tippingEscrow.write.sendTip([creator.account.address, amount], {
        account: sender.account,
      });

      // Check Contract state
      const [tipSender, tipCreator, tipAmount, createdAt, processed] =
        await tippingEscrow.read.tips([0n]);

      expect(tipSender).to.equal(getAddress(sender.account.address));
      expect(tipCreator).to.equal(getAddress(creator.account.address));
      expect(tipAmount).to.equal(amount);
      expect(processed).to.be.false;

      // Check Balance
      const escrowBalance = await mUSDT.read.balanceOf([tippingEscrow.address]);
      expect(escrowBalance).to.equal(amount);
    });

    it("Should fail if amount is 0", async function () {
      const { tippingEscrow, sender, creator } = await loadFixture(
        deployTippingEscrowFixture
      );
      await expect(
        tippingEscrow.write.sendTip([creator.account.address, 0n], {
          account: sender.account,
        })
      ).to.be.rejectedWith("Tip harus lebih dari 0");
    });

    it("Should fail if sending to self", async function () {
      const { tippingEscrow, sender } = await loadFixture(
        deployTippingEscrowFixture
      );
      const amount = parseUnits("100", 6);
      await expect(
        tippingEscrow.write.sendTip([sender.account.address, amount], {
          account: sender.account,
        })
      ).to.be.rejectedWith("Tidak bisa memberi tip ke diri sendiri");
    });
  });

  describe("Claiming Tips", function () {
    it("Should allow creator to claim tip within 24 hours", async function () {
      const { tippingEscrow, mUSDT, sender, creator } = await loadFixture(
        deployTippingEscrowFixture
      );
      const amount = parseUnits("100", 6);

      // Setup Tip
      await mUSDT.write.mint([sender.account.address, amount]);
      await mUSDT.write.approve([tippingEscrow.address, amount], {
        account: sender.account,
      });
      await tippingEscrow.write.sendTip([creator.account.address, amount], {
        account: sender.account,
      });

      // Claim
      await tippingEscrow.write.claimTip([0n], { account: creator.account });

      // Check State
      const [, , , , processed] = await tippingEscrow.read.tips([0n]);
      expect(processed).to.be.true;

      // Check Balances
      const creatorBalance = await mUSDT.read.balanceOf([
        creator.account.address,
      ]);
      expect(creatorBalance).to.equal(amount);
    });

    it("Should fail if non-creator tries to claim", async function () {
      const { tippingEscrow, mUSDT, sender, creator, otherAccount } =
        await loadFixture(deployTippingEscrowFixture);
      const amount = parseUnits("100", 6);

      // Setup
      await mUSDT.write.mint([sender.account.address, amount]);
      await mUSDT.write.approve([tippingEscrow.address, amount], {
        account: sender.account,
      });
      await tippingEscrow.write.sendTip([creator.account.address, amount], {
        account: sender.account,
      });

      await expect(
        tippingEscrow.write.claimTip([0n], { account: otherAccount.account })
      ).to.be.rejectedWith("Hanya creator yang bisa ambil");
    });

    it("Should fail to claim after 24 hours", async function () {
      const { tippingEscrow, mUSDT, sender, creator } = await loadFixture(
        deployTippingEscrowFixture
      );
      const amount = parseUnits("100", 6);

      await mUSDT.write.mint([sender.account.address, amount]);
      await mUSDT.write.approve([tippingEscrow.address, amount], {
        account: sender.account,
      });
      await tippingEscrow.write.sendTip([creator.account.address, amount], {
        account: sender.account,
      });

      // Fast forward 24 hours + 1 second
      await time.increase(24 * 60 * 60 + 1);

      await expect(
        tippingEscrow.write.claimTip([0n], { account: creator.account })
      ).to.be.rejectedWith("Waktu klaim sudah habis");
    });
  });

  describe("Refunding Tips", function () {
    it("Should allow refund after 24 hours", async function () {
      const { tippingEscrow, mUSDT, sender, creator } = await loadFixture(
        deployTippingEscrowFixture
      );
      const amount = parseUnits("100", 6);

      await mUSDT.write.mint([sender.account.address, amount]);
      await mUSDT.write.approve([tippingEscrow.address, amount], {
        account: sender.account,
      });
      await tippingEscrow.write.sendTip([creator.account.address, amount], {
        account: sender.account,
      });

      // Fast forward
      await time.increase(24 * 60 * 60 + 1);

      // Request Refund
      await tippingEscrow.write.requestRefund([0n]);

      // Check State
      const [, , , , processed] = await tippingEscrow.read.tips([0n]);
      expect(processed).to.be.true;

      // Check Balances
      const senderBalance = await mUSDT.read.balanceOf([
        sender.account.address,
      ]);
      const initialMintAmount = amount; // User had amount, sent it (0), got it back (amount)
                                        // Wait, minting adds to balance.
      // Mint gives user 'amount'. TransferFrom takes 'amount'. Balance = 0.
      // Refund gives 'amount'. Balance = amount.
      // Actually, be careful with minting if user already has balance or if reused.
      // In fixture, new deployment, sender starts with 0 (plus ETH). mUSDT balance 0.
      // mint -> 100. transfer -> 0. refund -> 100.
      expect(senderBalance).to.equal(amount);
    });

    it("Should fail to refund before 24 hours", async function () {
        const { tippingEscrow, mUSDT, sender, creator } = await loadFixture(
          deployTippingEscrowFixture
        );
        const amount = parseUnits("100", 6);
  
        await mUSDT.write.mint([sender.account.address, amount]);
        await mUSDT.write.approve([tippingEscrow.address, amount], {
          account: sender.account,
        });
        await tippingEscrow.write.sendTip([creator.account.address, amount], {
          account: sender.account,
        });
  
        await expect(
            tippingEscrow.write.requestRefund([0n])
        ).to.be.rejectedWith("Belum lewat 24 jam");
      });
  });
});
