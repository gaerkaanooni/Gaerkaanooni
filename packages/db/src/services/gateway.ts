export interface RefundGateway {
  refund(input: { paymentId: string; amountPaise: number; contributionId: string }): Promise<{ refundId: string }>
}

/** Deterministic gateway for dev, test and sandbox mode: no network, no money moves. */
export const stubRefundGateway: RefundGateway = {
  async refund({ contributionId }) {
    return { refundId: `rfnd_stub_${contributionId}` }
  },
}
