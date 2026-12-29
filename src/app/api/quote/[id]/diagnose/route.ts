import { z } from 'zod';
import { jsonResponse, getAuthSession } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { PricingService } from '@/services/pricing.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const diagnoseSchema = z.object({
  screenCracked: z.boolean().optional(),
  cameraIssue: z.boolean().optional(),
  fingerprintIssue: z.boolean().optional(),
  faceIdIssue: z.boolean().optional(),
  bodyDamage: z.boolean().optional(),
  speakerIssue: z.boolean().optional(),
  chargingPortIssue: z.boolean().optional(),
  batteryHealth: z.number().min(0).max(100).optional(),
  // Extended Cashify diagnostic fields
  canMakeCalls: z.boolean().optional(),
  touchScreenWorking: z.boolean().optional(),
  screenOriginal: z.boolean().optional(),
  replacementScreen: z.boolean().optional(),
  glassbroken: z.boolean().optional(),
  heavyDiscoloration: z.boolean().optional(),
  scratchOnScreen: z.boolean().optional(),
  backGlassBroken: z.boolean().optional(),
  bodyHeavyScratch: z.boolean().optional(),
  minorBodyScratch: z.boolean().optional(),
  dentBody: z.boolean().optional(),
  cameraGlassBroken: z.boolean().optional(),
  frontCameraIssue: z.boolean().optional(),
  backCameraIssue: z.boolean().optional(),
  wifiNotWorking: z.boolean().optional(),
  bluetoothIssue: z.boolean().optional(),
  volumeButtonIssue: z.boolean().optional(),
  powerButtonIssue: z.boolean().optional(),
  silentButtonIssue: z.boolean().optional(),
  microphoneIssue: z.boolean().optional(),
  audioReceiverIssue: z.boolean().optional(),
  vibrationIssue: z.boolean().optional(),
  proximitySensorIssue: z.boolean().optional(),
  simNotWorking: z.boolean().optional(),
  hasBox: z.boolean().optional(),
  hasCharger: z.boolean().optional(),
  hasBill: z.boolean().optional(),
  isUnderWarranty: z.boolean().optional(),
  deviceAgeMonths: z.number().min(0).optional(),
  isPhoneRepaired: z.boolean().optional(),
}).passthrough();

export async function OPTIONS() {
  return jsonResponse(null, 204);
}

export async function PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    // 1. Authenticate user or diagnose app agent key
    let session: any = null;
    try {
      session = await getAuthSession(req);
    } catch (_) {
      const agentKey = req.headers.get('x-agent-key');
      if (agentKey === 'wepick-diagnose-agent-token') {
        session = { id: 'DIAGNOSE_APP', role: 'DELIVERY_AGENT' };
      }
    }

    if (!session || !session.id) {
      // Fallback: check if header has any authorization or agent key
      const agentKey = req.headers.get('x-agent-key');
      if (agentKey === 'wepick-diagnose-agent-token') {
        session = { id: 'DIAGNOSE_APP', role: 'DELIVERY_AGENT' };
      } else {
        return jsonResponse({ error: 'Unauthorized: Authentication required' }, 401);
      }
    }

    const { id } = params;
    if (!id) {
      return jsonResponse({ error: 'Quote ID is required' }, 400);
    }

    const body = await req.json();

    // 2. Validate request parameters
    const parseResult = diagnoseSchema.safeParse(body);
    if (!parseResult.success) {
      return jsonResponse(
        {
          error: 'Validation failed',
          details: parseResult.error.errors.map((e) => ({
            field: e.path.join('.'),
            message: e.message,
          })),
        },
        400
      );
    }

    // 3. Find the Quote
    let quote = null;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(id);

    if (isObjectId) {
      quote = await prisma.quote.findUnique({
        where: { id },
      });
    }

    if (!quote) {
      quote = await prisma.quote.findUnique({
        where: { quoteNumber: id },
      });
    }

    if (!quote) {
      return jsonResponse({ error: 'Quote not found' }, 404);
    }

    // Check if the quote belongs to the logged-in user or if the user is a delivery agent assigned to it
    if (quote.userId !== session.id && session.role !== 'DELIVERY_AGENT' && session.role !== 'SUPER_ADMIN') {
      return jsonResponse({ error: 'Forbidden: You do not have permission to update this quote' }, 403);
    }

    const updates = parseResult.data;

    // 4. Merge existing quote data with new diagnostic answers
    const mergedData = {
      ...updates,
      brand: quote.brand,
      model: quote.model,
      storage: quote.storage,
      condition: (quote.condition || 'good') as 'excellent' | 'good' | 'average',
      screenCracked: updates.screenCracked ?? quote.screenCracked ?? false,
      batteryHealth: updates.batteryHealth ?? quote.batteryHealth ?? 100,
      cameraIssue: updates.cameraIssue ?? quote.cameraIssue ?? false,
      fingerprintIssue: updates.fingerprintIssue ?? quote.fingerprintIssue ?? false,
      faceIdIssue: updates.faceIdIssue ?? quote.faceIdIssue ?? false,
      bodyDamage: updates.bodyDamage ?? quote.bodyDamage ?? false,
      speakerIssue: updates.speakerIssue ?? quote.speakerIssue ?? false,
      chargingPortIssue: updates.chargingPortIssue ?? quote.chargingPortIssue ?? false,
    };

    // 5. Recalculate price on server side
    const calculation = await PricingService.calculateQuote(mergedData);

    // 6. Save the Quote using Prisma client
    const updatedQuote = await prisma.quote.update({
      where: { id: quote.id },
      data: {
        screenCracked: mergedData.screenCracked,
        batteryHealth: mergedData.batteryHealth,
        cameraIssue: mergedData.cameraIssue,
        fingerprintIssue: mergedData.fingerprintIssue,
        faceIdIssue: mergedData.faceIdIssue,
        bodyDamage: mergedData.bodyDamage,
        speakerIssue: mergedData.speakerIssue,
        chargingPortIssue: mergedData.chargingPortIssue,
        estimatedPrice: body.recalculatedPrice ? Number(body.recalculatedPrice) : calculation.estimatedPrice,
        finalPrice: body.recalculatedPrice ? Number(body.recalculatedPrice) : calculation.estimatedPrice,
        status: "recalculated",
        diagnosisCompleted: true,
      } as any,
    });

    return jsonResponse({
      success: true,
      quote: updatedQuote,
      calculation,
    });
  } catch (err: any) {
    console.error('Update Quote Diagnostics Error:', err);
    return jsonResponse(
      { error: err.message || 'Internal server error while updating diagnostics' },
      500
    );
  }
}
