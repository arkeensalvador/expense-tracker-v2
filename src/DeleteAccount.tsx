import { DeleteConfirmation } from './DeleteConfirmation'
import { accountUsage, deleteAccount } from './db'
import { money } from './finance'
import { type Account } from './model'
import { Modal, useTracker } from './ui'

export function DeleteAccount({
  account,
  withPlan,
  close,
}: {
  account: Account
  withPlan: boolean
  close: () => void
}) {
  const { data, go } = useTracker()
  const { transactions, bills } = accountUsage(data, account.id)
  const action = withPlan ? 'Delete plan and account' : 'Delete account'

  if (transactions || bills) {
    const links = [
      transactions && transactions + (transactions === 1 ? ' transaction' : ' transactions'),
      bills && bills + (bills === 1 ? ' recurring bill' : ' recurring bills'),
    ]
      .filter(Boolean)
      .join(' and ')
    return (
      <Modal title="Account in use" close={close}>
        <p>
          <strong>{account.name}</strong> is linked to {links}. Move these records to another
          account before deleting this one.
        </p>
        <p className="muted">
          {account.archived
            ? 'This account is already archived. Its balance and history are preserved.'
            : 'You can archive this account to hide it from new transactions and keep its history.'}
        </p>
        <div className="inline-actions justify-end">
          <button className="btn" onClick={close}>
            Close
          </button>
          <button
            className="btn primary"
            onClick={() => {
              close()
              if (transactions) go('Transactions', account.id)
              else go('Upcoming bills')
            }}
          >
            {transactions ? 'View transactions' : 'View bills'}
          </button>
        </div>
      </Modal>
    )
  }

  return (
    <DeleteConfirmation
      title={'Delete ' + account.name + '?'}
      close={close}
      action={action}
      onConfirm={(word) => deleteAccount(account, withPlan, word)}
      success={withPlan ? 'Plan and account deleted' : 'Account deleted'}
    >
      <p>
        This permanently removes the account{withPlan ? ', its repayment plan,' : ''} and its
        opening balance of <strong>{money(account.opening)}</strong>. This cannot be undone.
      </p>
    </DeleteConfirmation>
  )
}
