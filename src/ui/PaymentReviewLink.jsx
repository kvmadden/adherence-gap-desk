import React from 'react';

export function reviewHref(gapId) {
  const route = '#/plan?section=verification';
  return gapId ? route + '&gap=' + encodeURIComponent(gapId) : route;
}

export default function PaymentReviewLink({ gapId }) {
  return <a href={reviewHref(gapId)}>See the plan’s payment review</a>;
}
