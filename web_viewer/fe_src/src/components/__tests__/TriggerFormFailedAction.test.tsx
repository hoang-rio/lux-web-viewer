import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TriggerForm from '../trigger-dashboard/TriggerForm';
import { createEmptyTrigger } from '../trigger-dashboard/constants';
import type { IExecuteFailedAction, ITrigger } from '../../Intefaces';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

function makeTrigger(actionType: string, failure?: IExecuteFailedAction | null): ITrigger {
  return {
    ...createEmptyTrigger(),
    name: 'Test trigger',
    actions: [{ action_type: actionType, device_id: 'dev1', dps_key: '1', params: {} }],
    action_type: actionType,
    action_device_id: 'dev1',
    action_params: failure === undefined ? null : { execute_failed: failure },
  };
}

function renderForm(trigger: ITrigger, onSave = vi.fn()) {
  render(
    <TriggerForm
      trigger={trigger}
      devices={[{ id: 'dev1', name: 'Relay' } as never]}
      deviceMappings={{}}
      castConfigured={false}
      onSave={onSave}
      onCancel={() => {}}
    />,
  );
  return { onSave };
}

function failureSection(): HTMLElement {
  return screen.getByText('triggers.executeFailedSection').closest('.form-section') as HTMLElement;
}

describe('TriggerForm execute failed action', () => {
  it('is hidden when the main action is not a Tuya device control', () => {
    renderForm(makeTrigger('notification'));

    expect(screen.queryByText('triggers.executeFailedSection')).not.toBeInTheDocument();
  });

  it('defaults to do_nothing with only three options and no extra fields', () => {
    renderForm(makeTrigger('tuya_on'));

    const section = failureSection();
    const typeSelect = within(section).getByRole('combobox');
    expect(typeSelect).toHaveValue('do_nothing');
    expect(within(typeSelect).getAllByRole('option').map((o) => o.getAttribute('value'))).toEqual([
      'do_nothing',
      'notification',
      'retry',
    ]);
    expect(within(section).queryByText('triggers.notifTitle')).not.toBeInTheDocument();
    expect(within(section).queryByText('triggers.retryCount')).not.toBeInTheDocument();
  });

  it('shows fields only for the selected real action and defaults retry count to 3', () => {
    renderForm(makeTrigger('tuya_on'));

    const section = failureSection();
    const typeSelect = within(section).getByRole('combobox');

    fireEvent.change(typeSelect, { target: { value: 'notification' } });
    expect(within(section).getByText('triggers.notifTitle')).toBeInTheDocument();
    expect(within(section).queryByText('triggers.retryCount')).not.toBeInTheDocument();

    fireEvent.change(typeSelect, { target: { value: 'retry' } });
    expect(within(section).getByText('triggers.retryCount')).toBeInTheDocument();
    expect(within(section).queryByText('triggers.notifTitle')).not.toBeInTheDocument();
    expect(within(section).getByRole('spinbutton')).toHaveValue(3);
  });

  it('saves do_nothing as the default failure action', () => {
    const { onSave } = renderForm(makeTrigger('tuya_on'));

    fireEvent.click(screen.getByText('triggers.save'));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      action_params: expect.objectContaining({
        execute_failed: { action_type: 'do_nothing' },
      }),
    }));
  });

  it('migrates an empty legacy notification config to do_nothing on edit and save', () => {
    const { onSave } = renderForm(makeTrigger('tuya_on', {
      action_type: 'notification', notification_title: '', notification_body: '',
    }));

    expect(within(failureSection()).getByRole('combobox')).toHaveValue('do_nothing');
    fireEvent.click(screen.getByText('triggers.save'));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      action_params: expect.objectContaining({
        execute_failed: { action_type: 'do_nothing' },
      }),
    }));
  });

  it('saves a single failure action with the configured retry count', () => {
    const { onSave } = renderForm(makeTrigger('tuya_set'));

    const section = failureSection();
    fireEvent.change(within(section).getByRole('combobox'), { target: { value: 'retry' } });
    fireEvent.change(within(section).getByRole('spinbutton'), { target: { value: '5' } });
    fireEvent.click(screen.getByText('triggers.save'));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      action_params: expect.objectContaining({
        execute_failed: expect.objectContaining({ action_type: 'retry', retry_count: 5 }),
      }),
    }));
  });

  it('rejects an empty notification failure action', () => {
    const { onSave } = renderForm(makeTrigger('tuya_on'));

    const section = failureSection();
    fireEvent.change(within(section).getByRole('combobox'), { target: { value: 'notification' } });
    fireEvent.click(screen.getByText('triggers.save'));

    expect(onSave).not.toHaveBeenCalled();
    expect(within(section).getByText('triggers.failureNotificationRequired')).toBeInTheDocument();
  });

  it('accepts a notification failure action with content', () => {
    const { onSave } = renderForm(makeTrigger('tuya_on'));

    const section = failureSection();
    fireEvent.change(within(section).getByRole('combobox'), { target: { value: 'notification' } });
    fireEvent.change(within(section).getByPlaceholderText('triggers.notifTitlePlaceholder'), {
      target: { value: 'Relay failed' },
    });
    fireEvent.click(screen.getByText('triggers.save'));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      action_params: expect.objectContaining({
        execute_failed: expect.objectContaining({
          action_type: 'notification', notification_title: 'Relay failed',
        }),
      }),
    }));
  });

  it('clears the failure action when the main action changes away from Tuya', () => {
    const { onSave } = renderForm(makeTrigger('tuya_on'));

    const mainRow = document.querySelector('.action-row') as HTMLElement;
    fireEvent.change(within(mainRow).getAllByRole('combobox')[0], { target: { value: 'notification' } });
    fireEvent.click(screen.getByText('triggers.save'));

    expect(screen.queryByText('triggers.executeFailedSection')).not.toBeInTheDocument();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      action_params: expect.objectContaining({ execute_failed: null }),
    }));
  });
});
