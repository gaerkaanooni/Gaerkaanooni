export interface RefundGateway {
  refund(input: { paymentId: string; amountPaise: number; contributionId: string }): Promise<{ refundId: string }>
  /** True for a gateway that moves no money. Only a sandbox gateway may refund a pledge that has no gateway payment. */
  sandbox?: boolean
}

/** Deterministic gateway for dev, test and sandbox mode: no network, no money moves. */
export const stubRefundGateway: RefundGateway = {
  sandbox: true,
  async refund({ contributionId }) {
    return { refundId: `rfnd_stub_${contributionId}` }
  },
}
