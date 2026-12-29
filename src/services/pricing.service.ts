import { prisma } from '@/lib/prisma';

export interface QuoteCalculationRequest {
  brand: string | null;
  model: string | null;
  storage: string | null;
  condition: string;
  launchPrice?: number;
  modelSlug?: string;
  screenCracked?: boolean;
  batteryHealth?: number;
  cameraIssue?: boolean;
  fingerprintIssue?: boolean;
  faceIdIssue?: boolean;
  bodyDamage?: boolean;
  speakerIssue?: boolean;
  chargingPortIssue?: boolean;
  ram?: string;
  deviceAge?: string;
  screenIssue?: boolean;
  replacementScreen?: boolean;
  glassbroken?: boolean;
  heavyDiscoloration?: boolean;
  scratchOnScreen?: boolean;
  bodyHeavyScratch?: boolean;
  minorBodyScratch?: boolean;
  cameraGlassBroken?: boolean;
  simNotWorking?: boolean;
  frontCameraIssue?: boolean;
  backCameraIssue?: boolean;
  volumeButtonIssue?: boolean;
  wifiNotWorking?: boolean;
  silentButtonIssue?: boolean;
  powerButtonIssue?: boolean;
  audioReceiverIssue?: boolean;
  microphoneIssue?: boolean;
  bluetoothIssue?: boolean;
  vibrationIssue?: boolean;
  proximitySensorIssue?: boolean;
  hasChargerAndBox?: boolean;
  hasBill?: boolean;
  warrantyMonths?: number;
  [key: string]: any;
}

export interface QuoteCalculationResponse {
  success: boolean;
  canBuyback?: boolean;
  rejectionReason?: string;
  estimatedPrice: number;
  launchPrice: number;
  priceSource: string;
  breakdown: {
    basePrice: number;
    deductions: Array<{ label: string; amount: number }>;
    bonuses: Array<{ label: string; amount: number }>;
    totalDeduction: number;
    totalBonus: number;
  };
  valuationBreakdown?: {
    finalQuote: number;
    basePrice: number;
    defectDeductionsTotal: number;
    appliedDeductions: Array<{ fault: string; penalty: number }>;
  };
  summary?: string;
}

function cleanModelName(model: string, brand: string): string {
  if (!model) return '';
  const regex = new RegExp(`^${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i');
  return model.replace(regex, '').trim();
}

export function checkIfDeviceSupportsEsim(brand: string = '', model: string = ''): boolean {
  const b = brand.toLowerCase();
  const m = model.toLowerCase();

  if (b.includes('apple') || m.includes('iphone')) {
    if (
      m.includes('iphone xs') ||
      m.includes('iphone xr') ||
      m.includes('iphone 11') ||
      m.includes('iphone 12') ||
      m.includes('iphone 13') ||
      m.includes('iphone 14') ||
      m.includes('iphone 15') ||
      m.includes('iphone 16') ||
      m.includes('iphone 17') ||
      m.includes('iphone se')
    ) {
      return true;
    }
    return false;
  }

  if (b.includes('samsung')) {
    if (
      m.includes('s20') || m.includes('s21') || m.includes('s22') ||
      m.includes('s23') || m.includes('s24') || m.includes('note 20') ||
      m.includes('fold') || m.includes('flip') || m.includes('a54') || m.includes('a55')
    ) {
      return true;
    }
    return false;
  }

  if (b.includes('google') || m.includes('pixel')) {
    if (m.includes('pixel 3') || m.includes('pixel 4') || m.includes('pixel 5') || m.includes('pixel 6') || m.includes('pixel 7') || m.includes('pixel 8') || m.includes('pixel 9')) {
      return true;
    }
  }

  if (b.includes('oneplus')) {
    if (m.includes('11') || m.includes('12') || m.includes('open') || m.includes('13')) {
      return true;
    }
  }

  return false;
}

export function checkIfDeviceSupportsDualEsim(brand: string = '', model: string = ''): boolean {
  const b = brand.toLowerCase();
  const m = model.toLowerCase();

  if (b.includes('apple') || m.includes('iphone')) {
    if (
      m.includes('iphone 13') ||
      m.includes('iphone 14') ||
      m.includes('iphone 15') ||
      m.includes('iphone 16') ||
      m.includes('iphone 17')
    ) {
      return true;
    }
  }

  if (b.includes('samsung') && (m.includes('s24') || m.includes('fold 5') || m.includes('fold 6') || m.includes('flip 5') || m.includes('flip 6'))) {
    return true;
  }

  if ((b.includes('google') || m.includes('pixel')) && (m.includes('pixel 7') || m.includes('pixel 8') || m.includes('pixel 9'))) {
    return true;
  }

  return false;
}

function escapeMongoRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getDepreciationRate(brand?: string, model?: string, ageYears: number = 1): number {
  const b = (brand || '').toLowerCase();
  const m = (model || '').toLowerCase();
  const isApple = b.includes('apple') || m.includes('iphone');
  if (ageYears <= 0) return isApple ? 0.85 : 0.75;
  if (ageYears === 1) return isApple ? 0.70 : 0.60;
  if (ageYears === 2) return isApple ? 0.58 : 0.45;
  if (ageYears === 3) return isApple ? 0.48 : 0.35;
  if (ageYears === 4) return isApple ? 0.38 : 0.28;
  return isApple ? 0.30 : 0.20;
}

function estimateDynamicMSRP(brand?: string, model?: string, storage?: string): number {
  const b = (brand || '').toLowerCase();
  const m = (model || '').toLowerCase();
  const s = (storage || '').toLowerCase();

  let baseMSRP = 25000;

  if (b.includes('apple') || m.includes('iphone')) {
    if (m.includes('pro max')) baseMSRP = 140000;
    else if (m.includes('pro')) baseMSRP = 120000;
    else if (m.includes('plus')) baseMSRP = 90000;
    else baseMSRP = 80000;
  } else if (b.includes('samsung')) {
    if (m.includes('fold')) baseMSRP = 150000;
    else if (m.includes('ultra')) baseMSRP = 125000;
    else if (m.includes('flip')) baseMSRP = 90000;
    else if (m.includes('s24') || m.includes('s23') || m.includes('s22')) baseMSRP = 75000;
    else baseMSRP = 30000;
  } else if (b.includes('oneplus')) {
    if (m.includes('open') || m.includes('12 pro') || m.includes('11 pro')) baseMSRP = 65000;
    else baseMSRP = 40000;
  } else if (b.includes('google') || b.includes('pixel')) {
    if (m.includes('pro')) baseMSRP = 90000;
    else baseMSRP = 55000;
  } else if (b.includes('xiaomi') || b.includes('mi')) {
    if (m.includes('ultra') || m.includes('14 pro') || m.includes('13 pro')) baseMSRP = 70000;
    else baseMSRP = 25000;
  }

  if (s.includes('512') || s.includes('1tb') || s.includes('1 tb')) {
    baseMSRP = Math.round(baseMSRP * 1.2);
  } else if (s.includes('256')) {
    baseMSRP = Math.round(baseMSRP * 1.1);
  }

  return baseMSRP;
}

function estimateDynamicYear(model?: string): number {
  const m = String(model || '');
  const match = m.match(/\b(202[0-6])\b/);
  if (match) return parseInt(match[1], 10);
  const numMatch = m.match(/\b(\d+)\b/);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    if (num === 17) return 2025;
    if (num === 16) return 2024;
    if (num === 15) return 2023;
    if (num === 14) return 2022;
    if (num === 13) return 2021;
  }
  return 2023;
}

function getiPhoneGeneration(...args: any[]): number {
  const model = String(args[0] || '');
  const match = model.match(/\b(\d+)\b/);
  return match ? parseInt(match[1]) : 13;
}

export class PricingService {
  static async calculateQuote(
    data: QuoteCalculationRequest
  ): Promise<QuoteCalculationResponse> {
    let basePriceExcellent = 0;
    let launchPrice = 0;
    let releaseYear = 2026;
    let hasRequestBasePrice = false;

    let priceSource:
      | 'database'
      | 'cashify'
      | 'api'
      | 'estimate' = 'estimate';

    const condition = data.condition
      .trim()
      .toLowerCase();

    if (
      !['excellent', 'good', 'average'].includes(
        condition
      )
    ) {
      throw new Error(
        `Invalid condition: '${data.condition}'`
      );
    }

    /*
     * IMPORTANT:
     *
     * Current market/Cashify price is already a resale price.
     * NEVER apply another generic 10% condition reduction
     * to it before defect deductions.
     */
    let hasConditionSpecificDatabasePrice = false;
    let isCurrentMarketPrice = false;

    const brandStr = (data.brand || '').trim();
    const modelStr = (data.model || '').trim();
    const storageStr = (data.storage || '128 GB').trim();

    const cleanedModel = cleanModelName(
      modelStr,
      brandStr
    );

    const exactModel = escapeMongoRegex(
      modelStr
    );

    const exactCleanedModel =
      escapeMongoRegex(cleanedModel);

    const exactBrandPrefixedModel =
      escapeMongoRegex(
        `${brandStr} ${cleanedModel}`
      );

    /*
     * ==========================================================
     * STEP 1 — EXACT DEVICE DATABASE LOOKUP
     * ==========================================================
     */

          const storageCompact = storageStr.replace(/\s+/g, '');
          const storageSpaced = storageCompact.replace(/(\d+)(GB|TB)/i, '$1 $2');

          const storageFilter = {
            OR: [
              { storage: { equals: storageStr, mode: 'insensitive' as const } },
              { storage: { equals: storageCompact, mode: 'insensitive' as const } },
              { storage: { contains: `/${storageCompact}`, mode: 'insensitive' as const } },
              { storage: { contains: `/${storageSpaced}`, mode: 'insensitive' as const } },
              { storage: { contains: storageCompact, mode: 'insensitive' as const } },
            ],
          };

            // Prefer exact model match before partial `contains` (prevents "iPhone 17 pro" matching "iPhone 17 pro Max")
            const exactDevice = await prisma.deviceMaster.findFirst({
              where: {
                brand: { equals: brandStr, mode: 'insensitive' },
                AND: [
                  {
                    OR: [
                      { model: { equals: exactModel, mode: 'insensitive' } },
                      { model: { equals: exactCleanedModel, mode: 'insensitive' } },
                      { model: { equals: exactBrandPrefixedModel, mode: 'insensitive' } },
                    ],
                  },
                  storageFilter,
                ],
                isActive: true,
              },
            });

            const device =
              exactDevice ??
              (await prisma.deviceMaster.findFirst({
                where: {
                  brand: { equals: brandStr, mode: 'insensitive' },
                  AND: [
                    { model: { contains: exactCleanedModel, mode: 'insensitive' } },
                    storageFilter,
                  ],
                  isActive: true,
                },
          }));

    if (device) {
      /*
       * DeviceMaster contains an actual admin-managed
       * condition price; fallback to Excellent * condition ratio if Good/Average is 0.
       */
      if (condition === 'excellent') {
        basePriceExcellent = device.basePriceExcellent;
      } else if (condition === 'good') {
        basePriceExcellent = device.basePriceGood > 0
          ? device.basePriceGood
          : Math.round(device.basePriceExcellent * 0.90);
      } else {
        basePriceExcellent = device.basePriceAverage > 0
          ? device.basePriceAverage
          : Math.round(device.basePriceExcellent * 0.78);
      }

      hasConditionSpecificDatabasePrice = true;

      launchPrice =
        data.launchPrice ||
        device.launchPrice;

      priceSource = 'database';

      if (device.launchDate) {
        const y = parseInt(
          device.launchDate.split('-')[0],
          10
        );

        releaseYear = isNaN(y)
          ? 2024
          : y;
      }

      console.log(
        `[PricingService] DeviceMaster match: ` +
        `${data.brand} ${data.model} ${data.storage} ` +
        `→ ₹${basePriceExcellent}`
      );
    }

    /*
     * Check if client already provided a base price
     */
    if (!basePriceExcellent && data.basePrice && data.basePrice > 0) {
      basePriceExcellent = data.basePrice;
      launchPrice = data.launchPrice || data.basePrice;
      priceSource = 'estimate';
      hasRequestBasePrice = true;
      console.log(`[PricingService] Using client request basePrice: ₹${basePriceExcellent}`);
    }

    /*
     * ==========================================================
     * STEP 2 — DEVICE COLLECTION FALLBACK (MongoDB `Device` + `CurrentPrice`)
     * ==========================================================
     */
    if (!basePriceExcellent) {
      const dbDevice = await prisma.device.findFirst({
        where: {
          brand: { equals: brandStr, mode: 'insensitive' },
          OR: [
            { model: { equals: exactModel, mode: 'insensitive' } },
            { model: { equals: exactCleanedModel, mode: 'insensitive' } },
            { model: { contains: exactCleanedModel, mode: 'insensitive' } },
          ],
          storage: { equals: storageStr, mode: 'insensitive' },
        },
        include: { currentPrices: true },
      });

      if (dbDevice) {
        const storedPrice = dbDevice.currentPrices?.[0]?.price;
        if (storedPrice && storedPrice > 0) {
          basePriceExcellent = storedPrice;
          isCurrentMarketPrice = true;
          priceSource = 'database';
        } else if (dbDevice.launchPrice && dbDevice.launchPrice > 0) {
          const y = dbDevice.releaseDate ? parseInt(dbDevice.releaseDate.split('-')[0], 10) : 2024;
          const ageYears = Math.max(0, new Date().getFullYear() - (isNaN(y) ? 2024 : y));
          basePriceExcellent = Math.round(dbDevice.launchPrice * getDepreciationRate(brandStr, modelStr, ageYears));
          priceSource = 'database';
        }
        launchPrice = data.launchPrice || dbDevice.launchPrice || basePriceExcellent;
      }
    }

    if (!basePriceExcellent && data.launchPrice && data.launchPrice > 0) {
      launchPrice = data.launchPrice;
      const ageYears = Math.max(0, new Date().getFullYear() - (data.releaseYear || 2024));
      const mult = getDepreciationRate(brandStr, modelStr, ageYears);
      basePriceExcellent = Math.round(launchPrice * mult);
      priceSource = 'api';
    }

    /*
     * ==========================================================
     * STEP 4 — REQUEST BASE PRICE / DYNAMIC FALLBACK
     * ==========================================================
     */

    if (!basePriceExcellent && data.basePrice && data.basePrice > 0) {
      basePriceExcellent = data.basePrice;
      launchPrice = data.launchPrice || data.basePrice;
      priceSource = 'estimate';
      hasRequestBasePrice = true;
      console.log(
        `[PricingService] Request basePrice fallback: ` +
        `₹${basePriceExcellent}`
      );
    }

    if (!basePriceExcellent) {
      const estimatedMSRP =
        estimateDynamicMSRP(
          brandStr,
          modelStr,
          storageStr
        );

      const estimatedYear =
        estimateDynamicYear(
          modelStr
        );

      const currentYear =
        new Date().getFullYear();

      const estimatedAgeYears =
        Math.max(
          0,
          currentYear - estimatedYear
        );

      const clampedAge =
        Math.min(
          estimatedAgeYears,
          5
        );

      const mult =
        getDepreciationRate(
          brandStr,
          modelStr,
          clampedAge
        );

      basePriceExcellent =
        Math.round(
          estimatedMSRP * mult
        );

      launchPrice =
        estimatedMSRP;

      priceSource = 'estimate';

      console.log(
        `[PricingService] Dynamic fallback: ` +
        `MSRP=${estimatedMSRP}, ` +
        `year=${estimatedYear}, ` +
        `mult=${mult}, ` +
        `price=${basePriceExcellent}`
      );
    }

    /*
     * ==========================================================
     * CONDITION PRICE
     * ==========================================================
     */

    let basePrice =
      basePriceExcellent;

    if (
      !hasConditionSpecificDatabasePrice &&
      !isCurrentMarketPrice &&
      !hasRequestBasePrice
    ) {
      if (condition === 'good') {
        basePrice =
          Math.round(
            basePriceExcellent * 0.9
          );
      } else if (
        condition === 'average'
      ) {
        basePrice =
          Math.round(
            basePriceExcellent * 0.78
          );
      }
    }

    console.log(
      `[PricingService] Base price: ` +
      `₹${basePrice} ` +
      `(source=${priceSource}, ` +
      `market=${isCurrentMarketPrice})`
    );

    /*
     * ==========================================================
     * EXISTING DEDUCTION / BONUS ENGINE
     * ==========================================================
     */

    const isApple =
      brandStr
        .toLowerCase()
        .includes('apple') ||
      modelStr
        .toLowerCase()
        .includes('iphone');

    const iPhoneGen =
      isApple
        ? getiPhoneGeneration(
          modelStr
        )
        : 0;

    const deductions: {
      label: string;
      amount: number;
    }[] = [];

    const bonuses: {
      label: string;
      amount: number;
    }[] = [];

    /*
     * ==========================================================
     * STAGE 1 — WARRANTY & AGE MULTIPLIER (Applied BEFORE Defects)
     * ==========================================================
     */
    const ageStr = (data.deviceAge || '').toLowerCase();
    const ageMonths = data.deviceAgeMonths ?? 0;
    const isOutofWarranty = Boolean(
      data.isUnderWarranty === false ||
      data.hasBill === false ||
      ageStr.includes('above') ||
      ageStr.includes('1-2y') ||
      ageStr.includes('11') ||
      ageMonths > 11
    );

    let ageWarrantyMultiplier = 1.0;
    let ageWarrantyLabel = '';
    if (isOutofWarranty) {
      ageWarrantyMultiplier = isApple ? 0.7442 : 0.7613;
      ageWarrantyLabel = 'Out of Warranty / No Valid GST Bill';
    } else if (
      ageStr.includes('6to11') ||
      ageStr.includes('6-11') ||
      (ageMonths > 6 && ageMonths <= 11)
    ) {
      ageWarrantyMultiplier = isApple ? 0.8715 : 0.8470;
      ageWarrantyLabel = 'Device Age 6-11 Months';
    } else if (
      ageStr.includes('3to6') ||
      ageStr.includes('3-6') ||
      (ageMonths > 3 && ageMonths <= 6)
    ) {
      ageWarrantyMultiplier = isApple ? 0.8881 : 0.8717;
      ageWarrantyLabel = 'Device Age 3-6 Months';
    }

    const effectiveBasePrice = Math.round(basePrice * ageWarrantyMultiplier);
    if (ageWarrantyLabel && effectiveBasePrice < basePrice) {
      deductions.push({
        label: ageWarrantyLabel,
        amount: basePrice - effectiveBasePrice,
      });
    }

    let runningQuote = effectiveBasePrice;
    let defectCount = 0;

    const deduct = (
      label: string,
      pct: number,
      maxFlat?: number
    ) => {
      let amount = Math.round(runningQuote * pct);
      if (maxFlat && amount > maxFlat) {
        amount = maxFlat;
      }
      amount = Math.min(runningQuote, amount);

      if (amount > 0) {
        deductions.push({
          label,
          amount,
        });
        runningQuote = Math.max(0, runningQuote - amount);
        defectCount += 1;
      }
    };

    const bonus = (
      label: string,
      pct: number
    ) => {
      const amount =
        Math.round(
          basePrice * pct
        );

      if (amount > 0) {
        bonuses.push({
          label,
          amount,
        });
      }
    };

    /*
     * ==========================================================
     * CASHIFY CALIBRATED DEDUCTION & SCRAP FLOOR ENGINE
     * ==========================================================
     */

    /*
     * PRIORITY 1: Calling / Network Connectivity Failure (Absolute Highest Priority)
     */
    const isCallsDead = Boolean(
      data.simNotWorking ||
      data.calls_failed ||
      data.canMakeCalls === false ||
      data.cellularIssue ||
      data.networkIssue ||
      data.simType === 'calls_failed' ||
      data.simType === 'no_network'
    );

    if (isCallsDead) {
      let scrapFloor = 1180;
      if (basePrice < 8000 || launchPrice < 8000) {
        scrapFloor = 480;
      } else if (basePrice <= 23000) {
        scrapFloor = 780;
      } else {
        scrapFloor = 1180;
      }
      const deductionAmount = Math.max(0, basePrice - scrapFloor);

      return {
        success: true,
        estimatedPrice: scrapFloor,
        launchPrice,
        priceSource,
        breakdown: {
          basePrice,
          deductions: [{ label: 'Calling / Cellular Network Failed (Fixed Scrap Floor)', amount: deductionAmount }],
          bonuses: [],
          totalDeduction: deductionAmount,
          totalBonus: 0,
        },
        summary: `Calling/Network functionality dead. Immediate priority applied with fixed segment scrap value of ₹${scrapFloor.toLocaleString('en-IN')}.`,
      };
    }

    /*
     * PRIORITY 2: Touch Screen Working = false (Overrides all other defects)
     */
    if (data.touchScreenWorking === false || data.touchIssue) {
      let touchRetainRatio = 0.33; // Default ~67% deduction
      if (isApple && effectiveBasePrice > 50000) {
        touchRetainRatio = 0.4941; // ~50.6% retained for premium Apple flagship
      } else if (effectiveBasePrice < 8000) {
        touchRetainRatio = 0.52; // Budget retain floor
      } else if (effectiveBasePrice <= 23000) {
        touchRetainRatio = 0.356; // Mid-range ~64.4% deduction
      }

      const finalTouchQuote = Math.round((effectiveBasePrice * touchRetainRatio) / 10) * 10;
      const deductionAmount = Math.max(0, basePrice - finalTouchQuote);

      return {
        success: true,
        estimatedPrice: finalTouchQuote,
        launchPrice,
        priceSource,
        breakdown: {
          basePrice,
          deductions: [{ label: 'Touch Screen Non-Functional (Priority Override)', amount: deductionAmount }],
          bonuses: [],
          totalDeduction: deductionAmount,
          totalBonus: 0,
        },
        summary: `Touch screen is non-functional. Priority override applied showing only touch screen faulty valuation of ₹${finalTouchQuote.toLocaleString('en-IN')}.`,
      };
    }

    /*
     * PRIORITY 3: Replacement Screen (Non-Original Screen)
     */
    if (data.replacementScreen || data.screenOriginal === false) {
      let nonOriginalRetainRatio = 0.534; // ~46.6% deduction
      if (isApple && effectiveBasePrice > 50000) {
        nonOriginalRetainRatio = 0.6266; // ~37.34% deduction for premium Apple flagship
      } else if (effectiveBasePrice <= 23000) {
        nonOriginalRetainRatio = 0.5621; // ~43.8% deduction for mid-range
      }

      const finalNonOriginalQuote = Math.round((effectiveBasePrice * nonOriginalRetainRatio) / 10) * 10;
      const deductionAmount = Math.max(0, basePrice - finalNonOriginalQuote);

      return {
        success: true,
        estimatedPrice: finalNonOriginalQuote,
        launchPrice,
        priceSource,
        breakdown: {
          basePrice,
          deductions: [{ label: 'Replacement Screen (Non-Original)', amount: deductionAmount }],
          bonuses: [],
          totalDeduction: deductionAmount,
          totalBonus: 0,
        },
        summary: `Non-original replacement screen reported. Priority override applied with fixed replacement screen valuation of ₹${finalNonOriginalQuote.toLocaleString('en-IN')}.`,
      };
    }

    // Partial SIM issue (e.g. Dual SIM 2nd slot damaged or eSIM issue)
    if (data.simType === 'dual_sim_slot2_damaged' || data.simType === 'esim_not_working' || data.simType === 'sim_slot_damaged' || data.simType === 'secondary_sim_damaged' || (data as any).simSlot2Damaged) {
      const hasEsim = checkIfDeviceSupportsEsim(brandStr, modelStr);
      const isDualEsim = (data as any).esimConfig === 'dual_esim' || checkIfDeviceSupportsDualEsim(brandStr, modelStr);

      let label = 'Secondary SIM Slot Faulty';
      if (hasEsim) {
        label = isDualEsim ? 'Secondary SIM / Dual eSIM Profile Faulty' : 'Secondary SIM / Single eSIM Profile Faulty';
      }
      deduct(label, 0.05); // 5% penalty for secondary eSIM / slot issue
    }

    /*
     * SCREEN COSMETIC DEFECTS (Group Dominant)
     */
    if (data.glassbroken || data.screenCracked || data.screenGlassBroken) {
      deduct('Glass Broken / Cracked', isApple ? 0.2920 : 0.3761);
    } else if (data.heavyDiscoloration || data.screenIssue || data.deadSpots || data.screenLines || data.screenSpots || data.screenShadow) {
      const isHeavySpot = Boolean(data.heavyDiscoloration || data.deadSpots || data.screenSpots);
      deduct(
        isHeavySpot ? 'Heavy Dead Spot / Screen Discoloration' : 'Display Lines / Minor Screen Spots',
        isHeavySpot ? (isApple ? 0.36 : 0.388) : (isApple ? 0.18 : 0.1264)
      );
    } else if (data.scratchOnScreen) {
      deduct('Scratch on Screen', isApple ? 0.06 : 0.0512);
    }

    /*
     * BODY & FRAME (Group Dominant + Tier-Calibrated)
     */
    if (data.backGlassBroken) {
      deduct('Back Glass Broken', isApple ? 0.32 : 0.20);
    }

    if (data.bodyDamage || data.dentBody) {
      deduct('Body Dents / Bent Frame', isApple ? 0.1797 : 0.1250);
    } else if (data.bodyHeavyScratch || data.heavyScratchBody) {
      deduct('Heavy Body Scratches', isApple ? 0.1397 : 0.1031);
    } else if (data.minorBodyScratch) {
      deduct('Minor Body Scratches', isApple ? 0.06 : 0.0512);
    }

    if (data.cameraGlassBroken || data.cameraGlassCrack) {
      deduct('Camera Glass Broken', isApple ? 0.0439 : 0.0867, 3500);
    }

    if (data.isPhoneRepaired || data.phoneRepaired) {
      deduct('Phone Previously Repaired', 0.08);
    }

    /*
     * CAMERAS (Calibrated Apple vs Android)
     */
    if (data.frontCameraIssue && data.backCameraIssue) {
      deduct('Front + Back Camera Not Working', isApple ? 0.1233 : 0.2060);
    } else if (data.backCameraIssue || data.cameraIssue) {
      deduct('Back Camera Not Working', isApple ? 0.0733 : 0.1195);
    } else if (data.frontCameraIssue) {
      deduct('Front Camera Not Working', isApple ? 0.0500 : 0.0867);
    }

    /*
     * FUNCTIONAL & BIOMETRICS (Repair-Cost Capped for Small Parts)
     */
    if (data.faceIdIssue) {
      deduct('Face ID / Biometrics Faulty', isApple ? 0.2197 : 0.2471);
    } else if (data.fingerprintIssue) {
      deduct('Fingerprint Sensor Faulty', isApple ? 0.0197 : 0.2363);
    }

    if (data.wifiNotWorking || data.bluetoothIssue) {
      deduct('Wi-Fi / Bluetooth Not Working', isApple ? 0.3197 : 0.3491);
    }

    if (data.speakerIssue || data.audioReceiverIssue) {
      deduct('Speaker / Earpiece Faulty', isApple ? 0.0413 : 0.0911, 3500);
    }

    if (data.microphoneIssue) {
      deduct('Microphone Faulty', isApple ? 0.0248 : 0.0540, 2500);
    }

    if (data.vibrationIssue) {
      deduct('Vibrator Faulty', isApple ? 0.0248 : 0.0540, 2500);
    }

    if (data.volumeButtonIssue || data.silentButtonIssue || data.powerButtonIssue) {
      deduct('Physical Buttons Faulty', isApple ? 0.0248 : 0.0540, 2500);
    }

    if (data.chargingPortIssue) {
      deduct('Charging Port Faulty', isApple ? 0.0413 : 0.0911, 3500);
    }

    if (data.proximitySensorIssue) {
      deduct('Proximity Sensor Not Working', isApple ? 0.0496 : 0.0732, 3000);
    }

    /*
     * BATTERY
     */
    const batteryHealth = data.batteryHealth ?? 100;
    if (batteryHealth < 80) {
      deduct('Battery Health < 80%', isApple ? 0.0560 : 0.0430);
    } else if (batteryHealth < 90) {
      deduct('Battery Health 80–90%', isApple ? 0.0306 : 0.0200);
    }

    /*
     * ACCESSORIES (Calibrated & Capped)
     */
    if (data.hasChargerAndBox === false || (data.hasBox === false && data.hasCharger === false)) {
      deduct('Missing Original Box & Charger', 0.08, 3000);
    } else if (data.hasBox === false) {
      deduct('Missing Original Box', 0.04, 1500);
    } else if (data.hasCharger === false) {
      deduct('Missing Original Charger', 0.04, 1500);
    }

    /*
     * ==========================================================
     * FINAL (Dynamic Segment Floor + Excessive Defect Gate)
     * ==========================================================
     */
    const totalDeduction = deductions.reduce(
      (sum, item) => sum + item.amount,
      0
    );

    const totalBonus = bonuses.reduce(
      (sum, item) => sum + item.amount,
      0
    );

    let minFloor = 1160;
    if (isApple) {
      minFloor = Math.max(1600, Math.round(effectiveBasePrice * 0.0734));
    } else if (effectiveBasePrice < 8000) {
      minFloor = 750;
    } else if (effectiveBasePrice <= 25000) {
      minFloor = 1160;
    } else {
      minFloor = Math.max(1600, Math.round(effectiveBasePrice * 0.0554));
    }

    // Reject only when device has severe/excessive compound damage
    const isExcessive =
      (runningQuote + totalBonus) <= 0 ||
      defectCount >= 7 ||
      (defectCount >= 5 && runningQuote < minFloor * 0.5);

    if (isExcessive) {
      return {
        success: true,
        canBuyback: false,
        rejectionReason: "Sorry, we can't take your device due to excessive physical or functional defects.",
        estimatedPrice: 0,
        launchPrice,
        priceSource,
        breakdown: {
          basePrice,
          deductions,
          bonuses,
          totalDeduction,
          totalBonus,
        },
        valuationBreakdown: {
          finalQuote: 0,
          basePrice,
          defectDeductionsTotal: totalDeduction,
          appliedDeductions: deductions.map(d => ({ fault: d.label, penalty: d.amount })),
        },
        summary: "Sorry, we can't take your device.",
      };
    }

    const rawEstimated = Math.max(minFloor, Math.round((runningQuote + totalBonus) / 10) * 10);
    const estimatedPrice = Math.min(basePrice, rawEstimated);

    console.log(
      `[PricingService] FINAL: ` +
      `${data.brand} ${data.model} ` +
      `${data.storage} → ₹${estimatedPrice}`
    );

    return {
      success: true,
      canBuyback: true,
      estimatedPrice,
      launchPrice,
      priceSource,
      breakdown: {
        basePrice,
        deductions,
        bonuses,
        totalDeduction,
        totalBonus,
      },
      valuationBreakdown: {
        finalQuote: estimatedPrice,
        basePrice,
        defectDeductionsTotal: totalDeduction,
        appliedDeductions: deductions.map(d => ({ fault: d.label, penalty: d.amount })),
      },
      summary: `Estimated buyback value for ${data.brand} ${data.model} (${data.storage}) is ₹${estimatedPrice.toLocaleString('en-IN')}.`,
    };
  }
}