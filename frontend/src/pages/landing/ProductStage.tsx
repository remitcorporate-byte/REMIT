import { Check, ShieldCheck } from 'lucide-react'
import { people, naira, RUN_TOTAL, OPENING_BALANCE } from './story'

/** The pinned product scene. Decorative: the same story is told in real text beside it. */
export function ProductStage() {
  return (
    <div className="stage" aria-hidden="true">
      <div className="stage-wallet" data-wallet>
        <div>
          <small>Available</small>
          <strong data-available>{naira(OPENING_BALANCE - RUN_TOTAL)}</strong>
        </div>
        <div className="stage-reserved">
          <small>Reserved</small>
          <strong data-reserved>{naira(0)}</strong>
        </div>
      </div>

      <div className="stage-rail" data-joins><i data-rail /></div>

      <div className="stage-run" data-joins>
        <div className="stage-run-head">
          <div>
            <small>January payroll</small>
            <strong data-total>{naira(RUN_TOTAL)}</strong>
          </div>
          <span className="stage-status" data-status>Paid</span>
        </div>
        <ul>
          {people.map((person) => (
            <li key={person.name} data-person>
              <img src={person.photo} alt="" width={34} height={34} />
              <span><b>{person.name}</b><small>{person.role}</small></span>
              <strong>{naira(person.amount)}</strong>
              <em data-person-status className="is-paid"><Check size={13} strokeWidth={3} /></em>
            </li>
          ))}
        </ul>
        <div className="stage-approval" data-approval>
          <ShieldCheck size={26} strokeWidth={1.7} />
          <b>Approve {naira(RUN_TOTAL)}</b>
          <small>Enter the code we emailed you</small>
          <div>{['4', '0', '9', '2', '7', '1'].map((digit, index) => <span key={index}><i data-digit>{digit}</i></span>)}</div>
        </div>
      </div>
    </div>
  )
}
