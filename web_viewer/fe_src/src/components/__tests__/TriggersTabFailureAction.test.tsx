import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TriggersTab from '../trigger-dashboard/TriggersTab';
import { createEmptyTrigger } from '../trigger-dashboard/constants';
import type { IExecuteFailedAction, ITrigger, ITriggerHistory } from '../../Intefaces';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

function makeTrigger(failure: IExecuteFailedAction | null): ITrigger {
  return {
    ...createEmptyTrigger(),
    name: 'Test trigger',
    action_params: { execute_failed: failure },
  };
}

function renderTab(trigger: ITrigger, history: ITriggerHistory[] = []) {
  render(
    <TriggersTab
      triggers={[trigger]}
      devices={[]}
      deviceMappings={{}}
      onAdd={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      onTest={vi.fn()}
      onToggle={vi.fn()}
      onShowHistory={vi.fn()}
      historyTriggerId={history.length ? trigger.id : null}
      triggerHistory={history}
      onCloseHistory={vi.fn()}
    />,
  );
}

describe('TriggersTab failure action display', () => {
  it('does not list do_nothing as an action item', () => {
    renderTab(makeTrigger({ action_type: 'do_nothing' }));

    expect(screen.queryByText('triggers.onFailed')).not.toBeInTheDocument();
  });

  it('lists a real failure action', () => {
    renderTab(makeTrigger({ action_type: 'retry', retry_count: 2 }));

    expect(screen.getByText(/triggers.onFailed/)).toBeInTheDocument();
    expect(screen.getByText(/triggers.actionRetry ×2/)).toBeInTheDocument();
  });

  it('does not show do_nothing in history details', () => {
    const trigger = makeTrigger({ action_type: 'do_nothing' });
    const history: ITriggerHistory[] = [{
      id: 1,
      trigger_id: trigger.id,
      triggered_at: '2026-01-01 00:00:00',
      status: 'error',
      message: 'Manual test: tuya_on',
      actions_detail: JSON.stringify({
        actions: [{ action_type: 'tuya_on', device_id: 'dev1', params: {} }],
        execute_failed: { action_type: 'do_nothing' },
      }),
    }];

    renderTab(trigger, history);

    expect(screen.queryByText(/triggers.onFailed/)).not.toBeInTheDocument();
  });
});
