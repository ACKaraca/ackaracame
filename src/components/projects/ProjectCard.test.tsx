import { render, screen, within } from '@testing-library/react';
import { Router } from 'wouter';
import { describe, expect, it } from 'vitest';
import { AppPreferencesProvider, localize } from '../../context/AppPreferences';
import { portfolioProjects } from '../../data/portfolio';
import { ProjectCard } from './ProjectCard';

const sampleProject = portfolioProjects[0]!;

describe('ProjectCard accessible link naming', () => {
  it('renders the stretched link on the h3 title without aria-label so accessible name matches visible title', () => {
    render(
      <Router base="/en">
        <AppPreferencesProvider routeLocale="en">
          <ProjectCard project={sampleProject} />
        </AppPreferencesProvider>
      </Router>,
    );

    const expectedTitle = localize(sampleProject.title, 'en');
    const heading = screen.getByRole('heading', { level: 3, name: expectedTitle });
    const link = within(heading).getByRole('link', { name: expectedTitle });

    expect(link).toHaveAttribute('href', `/en/work/${sampleProject.slug}`);
    expect(link).not.toHaveAttribute('aria-label');
    expect(link).toHaveAccessibleName(expectedTitle);
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('keeps metadata, technologies, and metrics outside the anchor element', () => {
    render(
      <Router base="/">
        <AppPreferencesProvider routeLocale="tr">
          <ProjectCard project={sampleProject} />
        </AppPreferencesProvider>
      </Router>,
    );

    const expectedTitle = localize(sampleProject.title, 'tr');
    const link = screen.getByRole('link', { name: expectedTitle });

    expect(link).toHaveTextContent(expectedTitle);
    expect(within(link).queryByRole('list')).not.toBeInTheDocument();
  });
});
