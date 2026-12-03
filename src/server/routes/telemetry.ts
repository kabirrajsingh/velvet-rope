import { Hono } from 'hono';
import { context } from '@devvit/web/server';
import {
  JourneyReceiptStatus as ProtoJourneyReceiptStatus,
  type JourneyReceipt as ProtoJourneyReceipt,
} from '@devvit/protos/json/devvit/plugin/telemetry/telemetry.js';
import {
  TelemetryPluginDefinition,
  type TelemetryPlugin,
} from '@devvit/protos/types/devvit/plugin/telemetry/telemetry.js';
import { getDevvitConfig } from '@devvit/shared-types/server/get-devvit-config.js';
import {
  TELEMETRY_UNSPECIFIED_RECEIPT,
  type JourneyReceipt,
  type JourneyReceiptStatus,
} from '@devvit/analytics/shared/reddit';

function mapReceiptStatus(status: ProtoJourneyReceiptStatus | undefined): JourneyReceiptStatus {
  switch (status) {
    case ProtoJourneyReceiptStatus.JOURNEY_RECEIPT_VALID:
      return 'JOURNEY_RECEIPT_VALID';
    case ProtoJourneyReceiptStatus.JOURNEY_RECEIPT_DENIED_NOT_ALLOWLISTED:
      return 'JOURNEY_RECEIPT_DENIED_NOT_ALLOWLISTED';
    case ProtoJourneyReceiptStatus.JOURNEY_RECEIPT_DENIED_RATE_LIMITED:
      return 'JOURNEY_RECEIPT_DENIED_RATE_LIMITED';
    case ProtoJourneyReceiptStatus.JOURNEY_RECEIPT_DENIED_DUPLICATE:
      return 'JOURNEY_RECEIPT_DENIED_DUPLICATE';
    case ProtoJourneyReceiptStatus.JOURNEY_RECEIPT_INVALID:
      return 'JOURNEY_RECEIPT_INVALID';
    case ProtoJourneyReceiptStatus.JOURNEY_RECEIPT_DENIED_DISABLED:
      return 'JOURNEY_RECEIPT_DENIED_DISABLED';
    case ProtoJourneyReceiptStatus.JOURNEY_RECEIPT_DENIED_PLAYTEST:
      return 'JOURNEY_RECEIPT_DENIED_PLAYTEST';
    default:
      return 'JOURNEY_RECEIPT_UNSPECIFIED';
  }
}

function toReceipt(raw: ProtoJourneyReceipt | undefined): JourneyReceipt {
  if (!raw) return TELEMETRY_UNSPECIFIED_RECEIPT;
  return {
    status: mapReceiptStatus(raw.status),
    message: raw.message ?? '',
  };
}

function getTelemetryClient(): TelemetryPlugin {
  return getDevvitConfig().use<TelemetryPlugin>(TelemetryPluginDefinition);
}

export const telemetryRoutes = new Hono();

telemetryRoutes.post('/journey/start', async (c) => {
  try {
    const res = await getTelemetryClient().StartJourney({}, context.metadata);
    return c.json({
      journeyId: res.journeyId ?? '',
      receipt: toReceipt(res.receipt),
    });
  } catch (err) {
    console.warn('telemetry /journey/start:', err);
    return c.json({ journeyId: '', receipt: TELEMETRY_UNSPECIFIED_RECEIPT });
  }
});

telemetryRoutes.post('/journey/progress', async (c) => {
  try {
    const body = await c.req.json<{
      journeyId?: string;
      progress?: number;
      action?: string;
      actionDetails?: string;
    }>();
    if (!body.journeyId || typeof body.progress !== 'number') {
      return c.json(
        { error: 'journeyId and progress are required', receipt: TELEMETRY_UNSPECIFIED_RECEIPT },
        400
      );
    }
    const res = await getTelemetryClient().JourneyProgress(
      {
        journeyId: body.journeyId,
        progress: body.progress,
        ...(body.action !== undefined ? { action: body.action } : {}),
        ...(body.actionDetails !== undefined ? { actionDetails: body.actionDetails } : {}),
      },
      context.metadata
    );
    return c.json({
      receipt: toReceipt(res.receipt),
      shouldNotifyClient: res.shouldNotifyClient === true,
    });
  } catch (err) {
    console.warn('telemetry /journey/progress:', err);
    return c.json({ receipt: TELEMETRY_UNSPECIFIED_RECEIPT, shouldNotifyClient: false });
  }
});

telemetryRoutes.post('/journey/interaction', async (c) => {
  try {
    const body = await c.req.json<{
      journeyId?: string;
      action?: string;
      actionDetails?: string;
    }>();
    if (!body.action) {
      return c.json(
        { error: 'action is required', receipt: TELEMETRY_UNSPECIFIED_RECEIPT },
        400
      );
    }
    const res = await getTelemetryClient().JourneyInteraction(
      {
        journeyId: body.journeyId ?? '',
        action: body.action,
        actionDetails: body.actionDetails ?? '',
      },
      context.metadata
    );
    return c.json({ receipt: toReceipt(res.receipt) });
  } catch (err) {
    console.warn('telemetry /journey/interaction:', err);
    return c.json({ receipt: TELEMETRY_UNSPECIFIED_RECEIPT });
  }
});

telemetryRoutes.post('/journey/end', async (c) => {
  try {
    const body = await c.req.json<{
      journeyId?: string;
      complete?: boolean;
      game?: { win?: boolean; score?: number };
    }>();
    if (!body.journeyId) {
      return c.json(
        { error: 'journeyId is required', receipt: TELEMETRY_UNSPECIFIED_RECEIPT },
        400
      );
    }
    const res = await getTelemetryClient().EndJourney(
      {
        journeyId: body.journeyId,
        complete: body.complete !== false,
        ...(body.game
          ? {
              game: {
                win: body.game.win === true,
                score: Number(body.game.score ?? 0),
              },
            }
          : {}),
      },
      context.metadata
    );
    return c.json({
      receipt: toReceipt(res.receipt),
      shouldNotifyClient: res.shouldNotifyClient === true,
    });
  } catch (err) {
    console.warn('telemetry /journey/end:', err);
    return c.json({ receipt: TELEMETRY_UNSPECIFIED_RECEIPT, shouldNotifyClient: false });
  }
});

telemetryRoutes.post('/journey/app-ready', async (c) => {
  try {
    const res = await getTelemetryClient().AppReady(
      { startupTimeMs: Math.round(performance.now()) },
      context.metadata
    );
    return c.json({ receipt: toReceipt(res.receipt) });
  } catch (err) {
    console.warn('telemetry /journey/app-ready:', err);
    return c.json({ receipt: TELEMETRY_UNSPECIFIED_RECEIPT });
  }
});
