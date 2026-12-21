import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareSellNowVsStore,
  computeLotInventory,
  computeSaleFinancials,
  recordPartialSale,
  recordStorageMovement
} from '../../src/services/harvestMarketReviewService.js';
import { createMarketDataProvider } from '../../src/services/marketProvider.js';

test('Harvest inventory reconciliation tracks partial sales and remaining stock accurately', () => {
  const lot = { id: 1, harvested_qty: 26.0, damaged_qty: 0.5, retained_qty: 1.5 };
  const movements = [{ harvest_lot_id: 1, movement_type: 'loss', quantity: 0.2 }];
  const sales = [{ harvest_lot_id: 1, quantity_sold: 15.0 }];
  const inv = computeLotInventory(lot, movements, sales);

  assert.equal(inv.availableQty, 8.8);
});

test('Partial sale rejects overselling beyond available lot stock', async () => {
  const fakeDb = {
    async query(sql) {
      if (sql.includes('FROM harvest_lots')) {
        return [{ id: 1, harvested_qty: 10.0, damaged_qty: 0, retained_qty: 0, unit: 'quintal' }];
      }
      if (sql.includes('FROM storage_movements')) return [];
      if (sql.includes('FROM sale_records')) return [{ harvest_lot_id: 1, quantity_sold: 7.0 }];
      return [];
    }
  };

  await assert.rejects(
    () =>
      recordPartialSale(fakeDb, 1, { integrations: {} }, {
        harvestLotId: 1,
        quantitySold: 4.0,
        pricePerUnitRupees: 4500
      }),
    (err) => err.code === 'EXCEEDS_AVAILABLE_STOCK'
  );

  await assert.rejects(
    () =>
      recordStorageMovement(fakeDb, 1, { integrations: {} }, {
        harvestLotId: 1,
        movementType: 'loss',
        quantity: 4.0
      }),
    (err) => err.code === 'EXCEEDS_AVAILABLE_STOCK'
  );
});

test('Sale money arithmetic reconciles gross, deductions, net, received and outstanding in paise', () => {
  const fin = computeSaleFinancials({
    quantitySold: 15,
    pricePerUnitPaise: 460000,
    deductionsPaise: 120000,
    transportCostPaise: 180000,
    feesPaise: 60000,
    amountReceivedPaise: 5000000
  });
  assert.equal(fin.grossAmountPaise, 6900000);
  assert.equal(fin.netAmountPaise, 6540000);
  assert.equal(fin.outstandingPaise, 1540000);
});

test('Market provider marks fixtures non-live and sell-vs-store refuses missing storage costs', async () => {
  const provider = createMarketDataProvider({ integrations: {} });
  const mkt = await provider.fetchMarketPrices({ district: 'Latur' });
  assert.equal(mkt.isLive, false);
  assert.match(mkt.sourceLabel, /demo fixtures/i);

  const cmpMissing = compareSellNowVsStore({
    availableQty: 9,
    currentOfferedPricePaise: 450000,
    expectedFuturePricePaise: null,
    storageCostPerMonthPaise: null
  });
  assert.equal(cmpMissing.comparable, false);
});
