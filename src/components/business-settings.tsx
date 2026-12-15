"use client";

import { useState, useTransition } from "react";
import { cancelInvite, changeRole, deleteBusiness, invitePerson, removePerson, renameBusiness, type PeopleResult } from "@/app/actions/business";
import { Icon } from "@/components/icon";

export type Person = { userId: string; email: string; role: "owner" | "editor"; joinedAt: string };
export type Invite = { id: string; email: string; role: "owner" | "editor"; sentAt: string };

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

type Notice = { ok: boolean; text: string; link?: string } | null;
const toNotice = (result: PeopleResult): Notice => (result.ok ? { ok: true, text: result.message, link: result.link } : { ok: false, text: result.error });

export function BusinessSettings(props: { name: string; role: "owner" | "editor"; me: string; emailReady: boolean; people: Person[]; invites: Invite[] }) {
  const owner = props.role === "owner";
  return (
    <>
      <NameCard name={props.name} />
      <PeopleCard {...props} owner={owner} />
      {owner ? <RemoveCard name={props.name} /> : null}
    </>
  );
}

function NameCard({ name }: { name: string }) {
  const [value, setValue] = useState(name);
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, start] = useTransition();
  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>Name</h2>
          <p>Shown in the menu, in emails from Merismos, and to people you invite.</p>
        </div>
      </div>
      <form
        className="business-name-form"
        onSubmit={(event) => {
          event.preventDefault();
          start(async () => setNotice(toNotice(await renameBusiness(value))));
        }}
      >
        <label className="field">
          <span>Business name</span>
          <input value={value} maxLength={80} onChange={(event) => setValue(event.target.value)} autoComplete="organization" />
        </label>
        <button className="button button-primary" type="submit" disabled={pending || value.trim() === name.trim()}>{pending ? "Saving…" : "Save"}</button>
      </form>
      {notice ? <p className={notice.ok ? "form-success" : "form-error"} role={notice.ok ? "status" : "alert"}>{notice.text}</p> : null}
    </section>
  );
}

function PeopleCard({ people, invites, me, owner, emailReady }: { people: Person[]; invites: Invite[]; me: string; owner: boolean; emailReady: boolean }) {
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, start] = useTransition();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"owner" | "editor">("editor");
  const [copied, setCopied] = useState(false);

  const act = (work: () => Promise<PeopleResult>) =>
    start(async () => {
      setCopied(false);
      setNotice(toNotice(await work()));
    });

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>People ({people.length})</h2>
          <p>Owners can do everything, including inviting people and removing the business. Editors can do everything else. Owners and editors both get the agent&rsquo;s emails and connection alerts.</p>
        </div>
      </div>

      <ul className="people-list">
        {people.map((person) => (
          <PersonRow key={person.userId} person={person} me={person.userId === me} owner={owner} pending={pending} act={act} />
        ))}
      </ul>

      {owner ? (
        <form
          className="invite-form"
          onSubmit={(event) => {
            event.preventDefault();
            act(async () => {
              const result = await invitePerson(email, role);
              if (result.ok) setEmail("");
              return result;
            });
          }}
        >
          <h3>Invite someone</h3>
          <div className="invite-fields">
            <label className="field">
              <span>Their email</span>
              <input type="email" required value={email} maxLength={320} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" />
            </label>
            <fieldset className="invite-role">
              <legend>As</legend>
              <label><input type="radio" name="role" checked={role === "editor"} onChange={() => setRole("editor")} /> Editor</label>
              <label><input type="radio" name="role" checked={role === "owner"} onChange={() => setRole("owner")} /> Owner</label>
            </fieldset>
            <button className="button button-primary" type="submit" disabled={pending || !email.trim()}>
              <Icon name="mail" size={15} />{pending ? "Working…" : emailReady ? "Send invite" : "Make invite link"}
            </button>
          </div>
          <p className="muted">They get a link that works for 14 days, only with that email. They can create an account with it even while sign-ups are limited.</p>
        </form>
      ) : (
        <p className="muted">Only an owner can invite people or change roles.</p>
      )}

      {notice ? (
        <div className={notice.ok ? "form-success" : "form-error"} role={notice.ok ? "status" : "alert"}>
          <p>{notice.text}</p>
          {notice.link ? (
            <div className="invite-link">
              <code>{notice.link}</code>
              <button
                type="button"
                className="button button-small"
                onClick={() => {
                  void navigator.clipboard?.writeText(notice.link!).then(() => setCopied(true));
                }}
              >
                <Icon name={copied ? "check" : "copy"} size={14} />{copied ? "Copied" : "Copy link"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {invites.length ? (
        <>
          <h3 className="invites-heading">Waiting to join</h3>
          <ul className="people-list">
            {invites.map((invite) => (
              <li key={invite.id} className="person-row">
                <span className="person-email">{invite.email}</span>
                <span className="person-role">{invite.role === "owner" ? "Owner" : "Editor"} · invited {day.format(new Date(invite.sentAt))}</span>
                {owner ? (
                  <span className="person-actions">
                    <button type="button" className="text-button" disabled={pending} onClick={() => act(() => invitePerson(invite.email, invite.role))}>Send again</button>
                    <button type="button" className="text-button" disabled={pending} onClick={() => act(() => cancelInvite(invite.id))}>Cancel</button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

function PersonRow({ person, me, owner, pending, act }: { person: Person; me: boolean; owner: boolean; pending: boolean; act: (work: () => Promise<PeopleResult>) => void }) {
  const [confirming, setConfirming] = useState(false);
  const other = person.role === "owner" ? "editor" : "owner";
  return (
    <li className="person-row">
      <span className="person-email">{person.email}{me ? <em> (you)</em> : null}</span>
      <span className="person-role">{person.role === "owner" ? "Owner" : "Editor"} · joined {day.format(new Date(person.joinedAt))}</span>
      {confirming ? (
        <span className="fix-confirm person-confirm" role="group" aria-label="Confirm">
          <span>{me ? "Leave this business? You'll need a new invite to come back." : `Remove ${person.email}? They can't open this business any more.`}</span>
          <span className="fix-confirm-actions">
            <button type="button" className="button button-primary button-small" disabled={pending} onClick={() => act(() => removePerson(person.userId))}>{pending ? "Working…" : me ? "Yes, leave" : "Yes, remove"}</button>
            <button type="button" className="button button-small" disabled={pending} onClick={() => setConfirming(false)}>Cancel</button>
          </span>
        </span>
      ) : (
        <span className="person-actions">
          {owner ? <button type="button" className="text-button" disabled={pending} onClick={() => act(() => changeRole(person.userId, other))}>{other === "owner" ? "Make owner" : "Make editor"}</button> : null}
          {owner || me ? <button type="button" className="text-button" disabled={pending} onClick={() => setConfirming(true)}>{me ? "Leave" : "Remove"}</button> : null}
        </span>
      )}
    </li>
  );
}

function RemoveCard({ name }: { name: string }) {
  const [typed, setTyped] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const matches = typed.trim().toLowerCase() === name.trim().toLowerCase();
  return (
    <section className="card remove-business">
      <div className="card-header">
        <div>
          <h2>Remove this business</h2>
          <p>Deletes everything in it for everyone: facts, research, plans, the stored logins for ads, Instantly, Apollo, Cal.com and HubSpot, campaigns&rsquo; history and the agent. Nothing changes in those accounts themselves. It can&rsquo;t be undone. While an email campaign is sending, pause it on Outreach first.</p>
        </div>
      </div>
      <label className="field">
        <span>Type <strong>{name}</strong> to confirm</span>
        <input value={typed} onChange={(event) => { setTyped(event.target.value); setAsking(false); }} autoComplete="off" />
      </label>
      {asking ? (
        <div className="fix-confirm" role="group" aria-label="Confirm">
          <p>Remove {name} and everything in it? This can&rsquo;t be undone.</p>
          <div className="fix-confirm-actions">
            <button
              type="button"
              className="button button-primary button-small"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setError(null);
                  // On success the action opens your next business; it only returns on a problem.
                  const result = await deleteBusiness(typed);
                  if (!result.ok) setError(result.error);
                })
              }
            >
              {pending ? "Removing…" : "Yes, remove it"}
            </button>
            <button type="button" className="button button-small" disabled={pending} onClick={() => setAsking(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" className="button" disabled={!matches} onClick={() => setAsking(true)}><Icon name="trash" size={15} />Remove this business</button>
      )}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </section>
  );
}
