"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { ANSWER_STEPS, MAX_ANSWER_CHARS, type AnswerKey, type BusinessAnswers } from "@/lib/analysis/answers";

/**
 * For a business without a website: a few short questions, one small step at
 * a time. The answers are then read the way a website would be.
 */
export function BusinessQuestions({
  answers,
  onChange,
  onSubmit,
  onWebsite,
  error,
  live,
}: {
  answers: BusinessAnswers;
  onChange: (answers: BusinessAnswers) => void;
  onSubmit: (answers: BusinessAnswers) => void;
  onWebsite: () => void;
  error: string;
  live: boolean;
}) {
  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const firstRender = useRef(true);
  const current = ANSWER_STEPS[step];
  const last = step === ANSWER_STEPS.length - 1;

  // Each new step starts at its first question.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    form.current?.querySelector<HTMLElement>("input, textarea")?.focus();
  }, [step]);

  const set = (key: AnswerKey, value: string) => onChange({ ...answers, [key]: value.slice(0, MAX_ANSWER_CHARS) });

  function next(event: FormEvent) {
    event.preventDefault();
    const missing = current.questions.find((question) => question.required && !answers[question.key].trim());
    if (missing) {
      setProblem(`Answer “${missing.label}” to go on.`);
      document.getElementById(`answer-${missing.key}`)?.focus();
      return;
    }
    setProblem("");
    if (!last) {
      setStep(step + 1);
      return;
    }
    onSubmit(Object.fromEntries(Object.entries(answers).map(([key, value]) => [key, value.trim()])) as BusinessAnswers);
  }

  return (
    <form ref={form} className="questions-card" onSubmit={next} noValidate>
      <div className="questions-progress">
        <p><span>Step {step + 1} of {ANSWER_STEPS.length}</span><strong>{current.title}</strong></p>
        <ol aria-hidden="true">
          {ANSWER_STEPS.map((item, index) => <li key={item.title} className={index <= step ? "done" : ""} />)}
        </ol>
      </div>

      {current.questions.map((question) => {
        const id = `answer-${question.key}`;
        const value = answers[question.key];
        return (
          <div className="question" key={question.key}>
            <label htmlFor={id}>
              {question.label}
              {question.required ? null : <span className="question-optional"> (optional)</span>}
            </label>
            {question.hint ? <p className="question-hint" id={`${id}-hint`}>{question.hint}</p> : null}
            {question.short ? (
              <input id={id} value={value} onChange={(event) => set(question.key, event.target.value)} placeholder={question.placeholder} maxLength={MAX_ANSWER_CHARS} aria-required={question.required} aria-describedby={question.hint ? `${id}-hint` : undefined} />
            ) : (
              <textarea id={id} rows={3} value={value} onChange={(event) => set(question.key, event.target.value)} placeholder={question.placeholder} maxLength={MAX_ANSWER_CHARS} aria-required={question.required} aria-describedby={question.hint ? `${id}-hint` : undefined} />
            )}
            {question.picks ? (
              <div className="toggle-chips" role="group" aria-label={`Quick picks for: ${question.label}`}>
                {question.picks.map((pick) => {
                  const on = hasPick(value, pick);
                  return (
                    <button key={pick} type="button" className={`toggle-chip${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => set(question.key, togglePick(value, pick))}>
                      {on ? <Icon name="check" size={13} /> : null}{pick}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}

      {problem || (last && error) ? <p className="form-error" role="alert">{problem || error}</p> : null}

      <div className="questions-actions">
        {step > 0 ? <button type="button" className="button" onClick={() => { setProblem(""); setStep(step - 1); }}><Icon name="arrowLeft" size={16} />Back</button> : null}
        <button className="button button-primary" type="submit">
          {last ? <>Write my profile <Icon name="arrowRight" size={16} /></> : <>Next <Icon name="arrowRight" size={16} /></>}
        </button>
      </div>
      {last ? <p className="form-help">{live ? "Takes about a minute and costs a few cents. Only what you typed here is used." : "Example mode: you'll see a made-up result until your AI key is added."}</p> : null}

      <div className="questions-switch">
        <span>Have a website?</span>
        <button type="button" className="button button-small" onClick={onWebsite}><Icon name="globe" size={14} />Read my website instead</button>
      </div>
    </form>
  );
}

function parts(text: string): string[] {
  return text.split(/,\s*/).map((part) => part.trim());
}

function hasPick(text: string, pick: string): boolean {
  return parts(text).some((part) => part.replace(/\.$/, "") === pick);
}

/** Quick picks live in the answer itself, as a comma-separated list the person can keep typing after. */
function togglePick(text: string, pick: string): string {
  if (hasPick(text, pick)) return parts(text).filter((part) => part.replace(/\.$/, "") !== pick).join(", ");
  const trimmed = text.trim().replace(/[.,]\s*$/, "");
  return trimmed ? `${trimmed}, ${pick}` : pick;
}
