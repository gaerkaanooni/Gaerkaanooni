'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { track } from '@/lib/analytics'

interface RazorpayCheckout {
  open: () => void
}

interface RazorpayResponse {
  razorpay_payment_id: string
  razorpay_signature: string
}

const METHODS = ['UPI', 'Card', 'Netbanking'] as const
type Method = (typeof METHODS)[number]
type Step = 'amount' | 'checkout' | 'processing' | 'done' | 'error' | 'unconfirmed'

const PLATFORM_FEE_PERCENT = 5
const QUICK_AMOUNTS = [100, 250, 500, 1000, 2500] as const

function loadRazorpayScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window !== 'undefined' && (window as unknown as Record<string, unknown>).Razorpay) {
      resolve()
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Could not load the payment gateway'))
    document.body.appendChild(script)
  })
}

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export default function BackForm({
  campaignId,
  mode,
}: {
  campaignId: string
  mode: 'live' | 'stub' | 'disabled'
}) {
  const [amount, setAmount] = useState('')
  const [step, setStep] = useState<Step>('amount')
  const [method, setMethod] = useState<Method>('UPI')
  const [contributionId, setContributionId] = useState('')
  const [grossPaise, setGrossPaise] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [paying, setPaying] = useState(false)

  const feePaise = Math.floor((grossPaise * PLATFORM_FEE_PERCENT) / 100)
  const netPaise = grossPaise - feePaise

  const chosenRupees = Number(amount)
  const chosenPaise = Number.isFinite(chosenRupees) && chosenRupees > 0 ? Math.round(chosenRupees * 100) : 0
  const chosenFee = Math.floor((chosenPaise * PLATFORM_FEE_PERCENT) / 100)

  async function confirmPayment(id: string, payment?: { paymentId: string; signature: string }) {
    const res = await fetch(`/api/campaigns/${campaignId}/back/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contributionId: id, ...(payment ?? {}) }),
    })
    if (!res.ok) throw new Error('Payment confirmation failed')
    return res.json()
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const rupees = Number(amount)
    if (!Number.isFinite(rupees) || rupees <= 0) {
      setError('Enter a positive amount in rupees')
      setStep('error')
      return
    }
    setError('')
    setBusy(true)
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/back`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grossAmountPaise: Math.round(rupees * 100), gatewayFeePaise: 0 }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Backing failed')

      setContributionId(body.id)
      setGrossPaise(body.amountPaise ?? Math.round(rupees * 100))
      void track({ name: 'back_intent', props: { campaignId, amountPaise: Math.round(rupees * 100) } })

      if (!body.razorpayOrderId) {
        setStep('checkout')
        return
      }

      await loadRazorpayScript()
      const Rzp = (window as unknown as { Razorpay: new (options: object) => RazorpayCheckout }).Razorpay
      const rzp = new Rzp({
        key: body.razorpayKeyId,
        amount: body.amountPaise,
        currency: body.currency ?? 'INR',
        name: 'Gaerkaanooni',
        order_id: body.razorpayOrderId,
        // This callback runs after `submit` has returned, so it needs its own
        // error handling: by now the person has been charged.
        handler: async (response: RazorpayResponse) => {
          try {
            await confirmPayment(body.id, {
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            })
            setStep('done')
          } catch {
            setStep('unconfirmed')
          } finally {
            setPaying(false)
          }
        },
        modal: {
          ondismiss: () => {
            setPaying(false)
            setStep('amount')
          },
        },
      })
      // The form stays locked while the payment window is open, so a second
      // order cannot be opened behind it.
      setPaying(true)
      rzp.open()
    } catch {
      setError('Something went wrong. Please try again.')
      setStep('error')
    } finally {
      setBusy(false)
    }
  }

  async function pay(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setStep('processing')
    await new Promise((resolve) => setTimeout(resolve, 700))
    try {
      await confirmPayment(contributionId)
      setStep('done')
    } catch {
      setError('The payment could not be confirmed. Please try again.')
      setStep('error')
    }
  }

  const checkoutRef = useRef<HTMLParagraphElement>(null)
  const doneRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (step === 'checkout') checkoutRef.current?.focus()
    if (step === 'done') doneRef.current?.focus()
  }, [step])

  const reset = () => {
    setStep('amount')
    setAmount('')
    setContributionId('')
    setGrossPaise(0)
    setError('')
  }

  if (mode === 'disabled') {
    return (
      <div className="checkout">
        <p className="checkout-title">Pledging opens soon</p>
        <p>
          Online payments are being set up, so we are not taking pledges yet. Follow this matter to keep it on your
          list. When pledging opens, this is where you will do it.
        </p>
      </div>
    )
  }

  if (step === 'checkout') {
    return (
      <div className="checkout">
        <p className="checkout-title" ref={checkoutRef} tabIndex={-1}>
          Confirm your payment
        </p>
        <div className="checkout-summary">
          <div className="checkout-row">
            <span>Pledge</span>
            <strong>{inr(grossPaise)}</strong>
          </div>
          <div className="checkout-row muted">
            <span>Platform fee (5%)</span>
            <span>− {inr(feePaise)}</span>
          </div>
          <div className="checkout-row net">
            <span>Reaches the matter</span>
            <strong>{inr(netPaise)}</strong>
          </div>
        </div>

        <fieldset className="methods-set">
          <legend className="checkout-label">Pay with</legend>
          <div className="methods">
          {METHODS.map((m) => (
            <label key={m} className={`method ${method === m ? 'selected' : ''}`}>
              <input
                type="radio"
                name="method"
                value={m}
                checked={method === m}
                onChange={() => setMethod(m)}
              />
              <span>{m}</span>
            </label>
          ))}
          </div>
        </fieldset>

        <p className="sandbox-note">Sandbox checkout. No real money moves.</p>
        <div className="checkout-actions">
          <button type="button" onClick={pay}>
            Pay {inr(grossPaise)} securely
          </button>
          <button type="button" className="ghost" onClick={reset}>
            Change amount
          </button>
        </div>
        {error && (
          <p role="alert" className="gate-error">
            {error}
          </p>
        )}
      </div>
    )
  }

  if (step === 'unconfirmed') {
    return (
      <div className="checkout" role="alert">
        <p className="checkout-title">Payment received, confirmation pending</p>
        <p>
          Your payment went through, but we could not confirm it on this page. Do not pay again. It is recorded
          automatically within a few minutes and will then show in the totals here.
        </p>
        {contributionId && <p className="muted">Pledge reference: {contributionId}</p>}
      </div>
    )
  }

  if (step === 'processing') {
    return (
      <div className="checkout processing" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <p>
          Contacting your bank…<br />
          <span className="muted">Do not close this window.</span>
        </p>
      </div>
    )
  }

  if (step === 'done') {
    return (
      <div className="checkout done" aria-live="polite">
        <p className="done-check" aria-hidden="true">
          ✓
        </p>
        <p ref={doneRef} tabIndex={-1}>
          Thank you. Your pledge is recorded.
        </p>
        <div className="receipt">
          <div className="receipt-row">
            <span>Reference</span>
            <strong>TXN-{contributionId.slice(-6).toUpperCase()}</strong>
          </div>
          <div className="receipt-row">
            <span>Amount</span>
            <strong>{inr(grossPaise)}</strong>
          </div>
          {mode === 'stub' && (
            <div className="receipt-row">
              <span>Paid via</span>
              <strong>{method}</strong>
            </div>
          )}
          <div className="receipt-row">
            <span>Reaches the matter</span>
            <strong>{inr(netPaise)}</strong>
          </div>
        </div>
        <p className="receipt-note">
          The 5% platform fee covers payment processing. It is never charged on top. If this matter misses its goal by
          the deadline, your pledge is refunded in full.
        </p>
        <div className="cta-row">
          <Link href="/my">View your pledges</Link>
          <button type="button" className="ghost" onClick={reset}>
            Back another matter
          </button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={submit}>
      <div className="quick-amounts">
        {QUICK_AMOUNTS.map((amt) => (
          <button
            type="button"
            key={amt}
            className={`quick-amount ${Number(amount) === amt ? 'selected' : ''}`}
            aria-pressed={Number(amount) === amt}
            onClick={() => setAmount(String(amt))}
            disabled={busy || paying}
          >
            ₹{amt.toLocaleString('en-IN')}
          </button>
        ))}
      </div>
      <p className="split-line" id="split-line">
        {chosenPaise > 0
          ? `${inr(chosenPaise - chosenFee)} reaches the matter. ${inr(chosenFee)} covers the platform and payment processing.`
          : ''}
      </p>
      <label htmlFor="amount">Or enter an amount (₹)</label>
      <input
        id="amount"
        type="number"
        min="1"
        step="1"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        disabled={busy || paying}
        aria-describedby="split-line"
        placeholder="Your amount, in rupees"
      />
      {mode === 'stub' && <p className="sandbox-note">Sandbox mode: no real money moves.</p>}
      <button type="submit" disabled={busy || paying}>
        {busy ? 'Contacting…' : chosenPaise > 0 ? `Pledge ${inr(chosenPaise)}` : 'Choose an amount'}
      </button>
      <p className="back-reassure">
        You are charged when you pledge. If this matter misses its goal by the deadline, your pledge is refunded in full.
        5% comes out of your pledge; 95% reaches the matter.{' '}
        <Link href="/legal/terms">
          Terms
        </Link>
      </p>
      {step === 'error' && error && (
        <p role="alert" className="gate-error">
          {error}
        </p>
      )}
    </form>
  )
}
