import { IDeviceMapping, IExecuteFailedAction, ITrigger, ITriggerAction } from '../../Intefaces';

export const INVERTER_FIELDS = [
  { value: 'soc', label: 'triggers.condSOC' },
  { value: 'p_pv', label: 'triggers.condPVPower' },
  { value: 'p_discharge', label: 'triggers.condDischarge' },
  { value: 'p_charge', label: 'triggers.condCharge' },
  { value: 'fac', label: 'triggers.condGridFreq' },
  { value: 'p_eps', label: 'triggers.condEPS' },
  { value: 'p_to_grid', label: 'triggers.condToGrid' },
  { value: 'p_to_user', label: 'triggers.condToUser' },
  { value: 'v_bat', label: 'triggers.condBatVoltage' },
];

export const CONDITION_OPS = ['>', '<', '>=', '<=', '==', '!='];

export const DAY_KEYS = ['triggers.dayMon', 'triggers.dayTue', 'triggers.dayWed', 'triggers.dayThu', 'triggers.dayFri', 'triggers.daySat', 'triggers.daySun'];

export const TUYA_ACTION_TYPES = ['tuya_on', 'tuya_off', 'tuya_toggle', 'tuya_set'];
export const DEFAULT_RETRY_COUNT = 3;
export const MAX_RETRY_COUNT = 10;

export function isTuyaDeviceAction(actionType: string | undefined | null): boolean {
  return !!actionType && TUYA_ACTION_TYPES.includes(actionType);
}

/** The failure action is deliberately restricted to one of these types. */
export function getFailureActionTypeOptions(): { value: string; label: string }[] {
  return [
    { value: 'do_nothing', label: 'triggers.actionDoNothing' },
    { value: 'notification', label: 'triggers.actionNotification' },
    { value: 'retry', label: 'triggers.actionRetry' },
  ];
}

export function createDefaultExecuteFailed(): IExecuteFailedAction {
  return { action_type: 'do_nothing' };
}

/** Migrate legacy/empty configs to the do_nothing default. */
export function normalizeExecuteFailed(config: IExecuteFailedAction | null | undefined): IExecuteFailedAction {
  if (!config || (config.action_type !== 'notification' && config.action_type !== 'retry')) {
    return createDefaultExecuteFailed();
  }
  if (config.action_type === 'notification') {
    const title = String(config.notification_title ?? '').trim();
    const body = String(config.notification_body ?? '').trim();
    if (!title && !body) return createDefaultExecuteFailed();
    return { ...config };
  }
  const count = Number(config.retry_count);
  return {
    action_type: 'retry',
    retry_count: Number.isFinite(count) && count > 0
      ? Math.min(MAX_RETRY_COUNT, Math.max(1, Math.trunc(count)))
      : DEFAULT_RETRY_COUNT,
  };
}

/** do_nothing is a no-op and must not be listed as an action item. */
export function hasVisibleFailureAction(config: IExecuteFailedAction | null | undefined): config is IExecuteFailedAction {
  return !!config && (config.action_type === 'notification' || config.action_type === 'retry');
}

export function getDeviceDpsList(deviceId: string | null | undefined, mappings: Record<string, IDeviceMapping>): [string, { code: string; type: string; values?: { min?: number; max?: number; range?: string[] } }][] {
  if (!deviceId || !mappings[deviceId]) return [];
  return Object.entries(mappings[deviceId].mapping);
}

export function getActionTypeOptions(castConfigured: boolean): { value: string; label: string }[] {
  const options = [
    { value: 'notification', label: 'triggers.actionNotification' },
    { value: 'tuya_on', label: 'triggers.actionTurnOn' },
    { value: 'tuya_off', label: 'triggers.actionTurnOff' },
    { value: 'tuya_toggle', label: 'triggers.actionToggle' },
    { value: 'tuya_set', label: 'triggers.actionSetValue' },
  ];
  if (castConfigured) {
    options.push({ value: 'play_audio', label: 'triggers.actionPlayAudio' });
  }
  return options;
}

export function formatDays(daysStr: string | null, t: (key: string) => string): string {
  if (!daysStr) return '';
  return daysStr.split(',').map((d) => {
    const num = parseInt(d.trim());
    return t(DAY_KEYS[num - 1] || '');
  }).join(', ');
}

export function createEmptyTrigger(): ITrigger {
  return {
    id: 0,
    name: '',
    enabled: true,
    when_start_time: null,
    when_end_time: null,
    when_days: null,
    conditions: [{ condition_type: 'inverter', field: 'soc', op: '>=', value: 100 }],
    actions: [{ action_type: 'tuya_on', device_id: null, dps_key: '1', params: {} }],
    action_type: 'tuya_on',
    action_device_id: null,
    action_params: null,
    cooldown_seconds: 300,
    last_triggered_at: null,
    created_at: '',
  };
}

export function resolveActions(tr: ITrigger): ITriggerAction[] {
  if (tr.actions && tr.actions.length > 0) return tr.actions;
  return [{ action_type: tr.action_type, device_id: tr.action_device_id, dps_key: tr.action_params?.dp ? String(tr.action_params.dp) : '1', params: tr.action_params || {} }];
}
