/*
  Fake data for demo mode (Milestone 1, and ?demo=1 later).

  Items come from docs/Dialysis-Buddy-Starter-Item-List.csv. Counts and
  sends are invented, with dates worked out relative to "now" so the demo
  always looks current: last report 9 days ago, 12 of 19 items counted since.

  No personal data here: patient name, customer number, phones and emails
  are placeholders. Real values live only in the household's Sheet.
*/

function daysAgo(days, hour = 10, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

// ItemID, MaterialNo, Name, Section, UnitsPerBox, ScriptQty, ScriptPeriod, StockItem, Notes
const ITEM_ROWS = [
  ['I01', 'F00005652', 'FX CorDiax 80 Dialyser', 'Main', 24, 4, 'Weekly', true, ''],
  ['I02', '7502765000', 'Fistula Needle 15G 40cm Tubing', 'Main', 50, 8, 'Weekly', true, ''],
  ['I03', 'AU850082', 'Fistula Pack 82', 'Main', 24, 4, 'Weekly', true, ''],
  ['I04', 'F00007120', 'Bloodlines', 'Main', 20, 4, 'Weekly', true, ''],
  ['I05', '5060801', 'Bi Bag 900g (5008) for 4008S instrument', 'Main', 12, 4, 'Weekly', true, ''],
  ['I06', 'AP00277', 'Smartbag 211.25', 'Main', 2, 4, 'Weekly', true, 'Check units per box'],
  ['I07', 'AP0005157', '5 LTR Citrosteril', 'Main', 1, 2, 'Monthly', true, ''],
  ['I08', '7502790008', 'Saline 1L Bags', 'Main', 12, 8, 'Weekly', true, ''],
  ['I09', 'F00005662', 'Diasafe Plus Filter', 'Main', 1, 1, 'Every 3 months', true, ''],
  ['I10', 'F00007580', 'Transducer protector (Monitor Filter)', 'ZDO Process', 10, 5, 'Monthly', true, 'Check'],
  ['I11', 'VAR172', 'Sharps Bin 7.6L BD303506', 'ZDO Process', 1, 1, 'Monthly', true, ''],
  ['I12', 'BAN288', 'Transpore tape 25mm', 'ZDO Process', 12, 12, 'Monthly', true, 'Script is 1 box (12)'],
  ['I13', 'NZ205', 'USL Exam Glove Latex Powder Free LARGE (L)', 'ZDO Process', 100, 1, 'Monthly', true, 'Check script qty'],
  ['I14', 'CLN001', 'Bleach 2L Container', 'ZDO Process', 1, 1, 'Monthly', true, ''],
  ['I15', 'NZ123', 'Betadine', 'ZDO Process', 1, null, 'Monthly', true, 'Script qty blank on form'],
  ['I16', 'BAG018', 'White Plastic Bag 530mm x 990mm', 'ZDO Process', 50, 50, 'Monthly', true, ''],
  ['I17', 'NZ092', '5 Micron 10in Particle Filter', 'ZDO Process', 1, 2, 'Monthly', true, ''],
  ['I18', 'NZ095', 'Carbon Filter (order 2 for every 1 x NZ092)', 'ZDO Process', 1, 4, 'Monthly', true, ''],
  ['I19', '7502691011', 'SERIM HiSense Ultra 0.1 Chlor. 5167IN 50/Bottle', 'ZDO Process', 1, 1, 'Every 6 months', true, ''],
  ['I20', '7590000001', 'Delivery Freight Charge ($40 per delivery)', 'ZDO Process', 0, 1, 'Monthly', false, 'Not stock - order line only'],
  ['I21', 'M305191', '5LTR Citrosteril lid opener (initial delivery only)', 'ZDO Process', 0, null, '', false, 'Not stock - free of charge'],
];

// SlotID, ItemID, boxes, loose, counted since last report?
// Items sold singly (1 per box) keep their count in "boxes" and loose = 0.
const SLOT_ROWS = [
  ['B-01', 'I01', 1, 15, true],
  ['B-02', 'I02', 0, 9, true],
  ['B-03', 'I03', 0, 17, false],
  ['B-04', 'I04', 0, 16, true],
  ['B-05', 'I06', 1, 1, true],
  ['B-06', 'I10', 0, 9, false],
  ['B-07', 'I12', 0, 7, false],
  ['B-08', 'I13', 1, 40, true],
  ['B-09', 'I15', 3, 0, true],
  ['B-10', 'I11', 2, 0, true],
  ['S-01', 'I01', 2, 0, true],
  ['S-02', 'I04', 1, 0, true],
  ['S-03', 'I05', 2, 4, true],
  ['S-04', 'I08', 3, 6, true],
  ['S-05', 'I07', 2, 0, false],
  ['S-06', 'I09', 1, 0, true],
  ['S-07', 'I14', 2, 0, false],
  ['S-08', 'I16', 1, 20, false],
  ['S-09', 'I17', 3, 0, true],
  ['S-10', 'I18', 5, 0, false],
  ['S-11', 'I19', 1, 0, true],
];

export function makeDemoData() {
  const items = ITEM_ROWS.map(([itemId, materialNo, name, section, unitsPerBox, scriptQty, scriptPeriod, stockItem, notes], i) => ({
    itemId, materialNo, name, section, unitsPerBox, scriptQty, scriptPeriod, stockItem,
    formOrder: i + 1, active: true, notes,
  }));
  const unitsOf = new Map(items.map((i) => [i.itemId, i.unitsPerBox || 1]));

  const locations = [
    { locationId: 'L1', name: 'Bedroom', prefix: 'B', routeOrder: 1 },
    { locationId: 'L2', name: 'Shed', prefix: 'S', routeOrder: 2 },
  ];

  const slots = [];
  const counts = [];
  let n = 1;
  const addCount = (slotId, itemId, boxes, loose, countedAt) => {
    const total = boxes * unitsOf.get(itemId) + loose;
    counts.push({ countId: `C${String(n++).padStart(4, '0')}`, slotId, itemId, boxes, loose, total, countedAt, undone: false });
  };

  SLOT_ROWS.forEach(([slotId, itemId, boxes, loose, fresh], i) => {
    const prefix = slotId[0];
    slots.push({
      slotId, itemId,
      locationId: prefix === 'B' ? 'L1' : 'L2',
      shelfOrder: Number(slotId.slice(2)),
      active: true,
    });
    // An older count from before the last report, for every slot …
    const per = unitsOf.get(itemId);
    const older = boxes * per + loose + (fresh ? per > 1 ? Math.ceil(per / 2) : 1 : 0);
    addCount(slotId, itemId, Math.floor(older / per), older % per, daysAgo(15, 9, 30 + (i % 20)));
    // … and a new one for slots counted since.
    if (fresh) addCount(slotId, itemId, boxes, loose, daysAgo(1, 19, 5 + i));
  });

  const sends = [
    makeSend('S0002', daysAgo(9, 18, 42), 'Count before January delivery', 19, 0, items),
    makeSend('S0001', daysAgo(37, 17, 15), '', 16, 3, items),
  ];

  const settings = {
    recipientName: 'Ron (test)',
    recipientEmail: 'test@example.com',
    ccEmail: '',
    patientName: 'Demo Patient',
    customerNumber: '0000000',
    phone: '',
    helperName: 'Ron',
    helperPhone: '',
    lowWeeksThreshold: 2,
    deliveryFrequency: 'Every 2 to 3 months',
  };

  return { items, locations, slots, counts, sends, settings };
}

/** A past report with made-up lines (demo only). */
function makeSend(sendId, sentAt, note, fresh, carried, items) {
  const lines = items
    .filter((i) => i.stockItem)
    .map((i, k) => {
      const per = i.unitsPerBox || 1;
      const total = per * ((k % 3) + 1) + (k % 5);
      return {
        itemId: i.itemId,
        total,
        boxes: Math.floor(total / per),
        loose: total % per,
        lastCounted: sentAt,
      };
    });
  return { sendId, sentAt, sentTo: 'test@example.com', note, itemsFresh: fresh, itemsCarried: carried, lines };
}
