import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ProfileImage from './profile-image';
import ReviewCard from './review-card';

afterEach(cleanup);

describe('ProfileImage', () => {
  it.each([null, undefined, ''])('shows the default icon for %s', (src) => {
    render(
      <ProfileImage src={src} alt="Jamie" size={48} photoClassName="border-4" />
    );
    const image = screen.getByAltText('Jamie');
    expect(image).toHaveAttribute('src', '/icons/user.svg');
    expect(image).not.toHaveClass('border-4');
  });

  it('shows the uploaded photo with its frame', () => {
    render(
      <ProfileImage
        src="/img/user3.png"
        alt="Jamie"
        size={48}
        photoClassName="border-4"
      />
    );
    const image = screen.getByAltText('Jamie');
    expect(image.getAttribute('src')).toContain('user3.png');
    expect(image).toHaveClass('border-4');
  });

  it('falls back when a photo fails, then tries a new photo', () => {
    const { rerender } = render(
      <ProfileImage src="/img/broken.png" alt="Jamie" size={48} />
    );
    fireEvent.error(screen.getByAltText('Jamie'));
    expect(screen.getByAltText('Jamie')).toHaveAttribute(
      'src',
      '/icons/user.svg'
    );

    rerender(<ProfileImage src="/img/user3.png" alt="Jamie" size={48} />);
    expect(screen.getByAltText('Jamie').getAttribute('src')).toContain(
      'user3.png'
    );
  });
});

it('shows the default icon on a review without a photo', () => {
  render(
    <ReviewCard
      profileImage={null}
      profileName="Jamie"
      rating={5}
      reviewDate="12.21.2026"
      reviewContent="Helpful"
    />
  );
  expect(screen.getByAltText('Jamie')).toHaveAttribute(
    'src',
    '/icons/user.svg'
  );
});
