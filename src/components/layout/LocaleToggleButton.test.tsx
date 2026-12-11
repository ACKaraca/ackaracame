import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppPreferencesProvider } from '../../context/AppPreferences';
import { LocaleToggleButton } from './LocaleToggleButton';

describe('LocaleToggleButton', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('announces Switch to English with lang="en" on Turkish routes and switches locale on click', async () => {
    const user = userEvent.setup();
    const onLocaleChange = vi.fn();

    render(
      <AppPreferencesProvider routeLocale="tr" onLocaleChange={onLocaleChange}>
        <LocaleToggleButton className="locale-button" />
      </AppPreferencesProvider>,
    );

    const button = screen.getByRole('button', { name: /Switch to English/ });
    expect(button).toHaveAttribute('lang', 'en');
    expect(button).toHaveClass('locale-button');
    expect(button).toHaveTextContent('EN');

    await user.click(button);
    expect(onLocaleChange).toHaveBeenCalledWith('en');
  });

  it('announces Türkçeye geç with lang="tr" on English routes and preserves custom classes', async () => {
    const user = userEvent.setup();
    const onLocaleChange = vi.fn();

    render(
      <AppPreferencesProvider routeLocale="en" onLocaleChange={onLocaleChange}>
        <LocaleToggleButton className="corridor-chip corridor-chip--round" />
      </AppPreferencesProvider>,
    );

    const button = screen.getByRole('button', { name: /Türkçeye geç/ });
    expect(button).toHaveAttribute('lang', 'tr');
    expect(button).toHaveClass('corridor-chip', 'corridor-chip--round');
    expect(button).toHaveTextContent('TR');

    await user.click(button);
    expect(onLocaleChange).toHaveBeenCalledWith('tr');
  });
});
