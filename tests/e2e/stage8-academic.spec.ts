import { expect, test } from './fixtures';

test.describe(
  'Stage 8: Academic Presentation, Step Engine, Question Solver & Timed Mock',
  { tag: '@webgl' },
  () => {
    test('Academic Studio switches styles, 2D Lambert shading, Stencil Section handle & Step Guide', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('#/studio', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('canvas').first()).toBeVisible();

      // Open Display inspector tab where 3D CAD Material Finish & Shaded 2D reside
      await page.getByRole('tab', { name: 'Display' }).click();

      // Switch curated academic solid materials
      await page.getByTestId('academic-style-aluminum').click();
      await expect(page.getByTestId('academic-style-aluminum')).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      await page.getByTestId('academic-style-glass').click();
      await expect(page.getByTestId('academic-style-glass')).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      await page.getByTestId('academic-style-polymer').click();

      // Toggle 2D Shaded Solids (Lambert)
      const shaded2dBtn = page.getByTestId('toggle-shaded-2d');
      await shaded2dBtn.click();
      await expect(shaded2dBtn).toBeChecked();

      // Toggle Section Cut Plane, pick Y axis for Stencil Cap, and drive handle with button + keyboard
      await page.getByTitle('Section Cut Plane').click();
      await page.getByRole('button', { name: /^y$/i }).click();
      const slider = page.getByTestId('section-handle-slider');
      await expect(slider).toBeVisible();
      await page.getByTestId('section-handle-plus').click();
      await expect(slider).toHaveValue('10');
      await slider.focus();
      await page.keyboard.press(']');
      await expect(slider).toHaveValue('15');

      // Open Orthographic Step Guide player
      const stepToggle = page.getByTestId('toggle-orthographic-steps');
      await stepToggle.click();
      await expect(stepToggle).toHaveAttribute('aria-pressed', 'true');
      const player = page.getByTestId('construction-player');
      await expect(player).toBeVisible();
      await expect(player).toContainText('Step 1 / 4');
      await page.getByTestId('step-next').click();
      await expect(player).toContainText('Step 2 / 4');
    });

    test('Line Solver supports keyboard-only full step-by-step solve', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('#/studio/lines', { waitUntil: 'domcontentloaded' });
      const player = page.getByTestId('construction-player');
      await expect(player).toBeVisible();
      await expect(player).toContainText('Step 5 / 5');

      // Focus inside player toolbar and step backward with `[` to Step 1
      const prevBtn = page.getByTestId('step-prev');
      await prevBtn.focus();
      await page.keyboard.press('[');
      await expect(player).toContainText('Step 4 / 5');
      await page.keyboard.press('[');
      await page.keyboard.press('[');
      await page.keyboard.press('[');
      await expect(player).toContainText('Step 1 / 5');

      // Keyboard Hint (`h`), toggle construction lines (`c`), and jump to final (`f`)
      await page.keyboard.press('h');
      await expect(page.getByTestId('construction-hint-box')).toBeVisible();
      await page.keyboard.press('c');
      await expect(page.getByTestId('step-toggle-construction')).toHaveAttribute(
        'aria-pressed',
        'false'
      );
      await page.keyboard.press('c');
      await expect(page.getByTestId('step-toggle-construction')).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      await page.keyboard.press('f');
      await expect(player).toContainText('Step 5 / 5');
    });

    test('Planometric Studio runs Step Player, 3D Textured Diorama, True 35.3deg Isometric & Presentation mode', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('#/studio/planometric', { waitUntil: 'domcontentloaded' });
      const player = page.getByTestId('construction-player');
      await expect(player).toBeVisible();
      await page.getByTestId('construction-step-dot-1').click();
      await expect(player).toContainText('Step 2 / 4');

      // Switch to 3D Diorama
      await page.getByTestId('planometric-view-3d').click();
      await expect(page.locator('canvas').first()).toBeVisible();
      await page.getByTestId('planometric-cam-iso').click();
      await expect(page.getByTestId('planometric-cam-iso')).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('planometric-render-shaded').click();
      await page.getByTestId('planometric-render-realistic').click();
      await expect(page.getByTestId('planometric-render-realistic')).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      // Switch to Presentation Mode
      await page.getByTestId('planometric-view-presentation').click();
      await expect(page.getByTestId('planometric-view-presentation')).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      await expect(page.locator('canvas').first()).toBeVisible();
    });

    test('QuestionSolverModal shows editable "What I Understood" and QuizModal runs Timed Mock + JSON validation', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.addInitScript(() => {
        window.localStorage.setItem(
          'orthoview-user',
          JSON.stringify({
            name: 'Demo Student',
            email: '',
            branch: 'Mechanical',
            initials: 'DS',
            isDemo: true,
          })
        );
      });
      await page.goto('#/studio', { waitUntil: 'domcontentloaded' });

      // Open Exam Bank & Solver directly as authenticated guest profile
      await page.getByRole('button', { name: /Exam Bank & Solver/i }).click();
      await page.getByRole('button', { name: /Ask Custom Question/i }).click();
      await expect(page.getByTestId('what-i-understood')).toBeVisible();

      const textarea = page.locator('textarea').first();
      await textarea.fill(
        'Draw the development of lateral surface of a cone base diameter 50 mm height 60 mm.'
      );
      await expect(page.getByTestId('parser-unsupported-warning')).toBeVisible();

      // Override Height directly in "What I Understood" card and solve
      await page.getByLabel('Edit solid height mm').fill('88');
      await page.getByRole('button', { name: /Solve & Open Studio/i }).click();
      await expect(page.getByTestId('what-i-understood')).toHaveCount(0);

      // Open Quiz & Practice Modal
      await page.getByRole('button', { name: /^Quiz$/i }).click();
      await page.getByTestId('quiz-mode-mock').click();
      await expect(page.getByTestId('quiz-mock-timer')).toBeVisible();

      await page.getByRole('button', { name: /Directly BELOW/i }).click();
      await page.getByTestId('quiz-submit-btn').click();
      await expect(page.getByText('QUIZ COMPLETE!')).toBeVisible();
      await expect(page.getByTestId('quiz-badges').locator('svg')).toHaveCount(5);
      await expect(page.getByTestId('quiz-weak-topic')).toBeVisible();

      // Verify malformed JSON import fails safely without crashing
      await page.getByTestId('quiz-import-input').setInputFiles({
        name: 'bad.json',
        mimeType: 'application/json',
        buffer: Buffer.from('{bad json'),
      });
      await expect(page.getByRole('status')).toContainText(/not valid JSON/i);
    });
  }
);
