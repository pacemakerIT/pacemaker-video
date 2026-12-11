import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

// The test build must run the styled-jsx Babel transform (see vitest.config.mts).
// Without it, <style jsx> renders as a plain <style> tag inside the element and
// components styled this way behave differently in tests than in the app.
function StyledJsxProbe() {
  return (
    <div>
      probe
      <style jsx>{`
        div {
          color: red;
        }
      `}</style>
    </div>
  );
}

describe('styled-jsx transform', () => {
  it('scopes <style jsx> instead of leaving a raw style tag in the markup', () => {
    const { container } = render(<StyledJsxProbe />);

    expect(container.innerHTML).toMatch(/class="jsx-\d+"/);
    expect(container.querySelector('style')).toBeNull();
  });
});
