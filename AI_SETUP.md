# Connect your own Claude account

Roadie's tutor is Claude, made by Anthropic. This project comes without any account or key, so you connect your own. It stays on your computer.

Pick one:

| | Option A: API key | Option B: Claude subscription |
|---|---|---|
| Cost | Pay for what you use | Included in a paid plan, within its limits |
| Needs | A Claude Console account with credit | Claude Pro, Max, Ultra, Team or Enterprise (not Free) |
| Setup | Paste a key into a file | Install Claude Code and sign in |

**Which one?** Anthropic says apps built by other people should use an API key, so A is the clear choice. B is what Roadie uses if there's no key: it runs Claude Code on your computer with your own sign-in, for your own use. Anthropic's [current rules](https://code.claude.com/docs/en/legal-and-compliance) have the details, and they can change.

## Option A: API key

1. Sign in or create an account at [platform.claude.com](https://platform.claude.com).
2. Add credit under **Billing**. Consider setting a spend limit while you're there.
3. Under **API keys**, create a key and copy it. It's only shown once.
4. In the project folder, copy the example file:

   ```sh
   # Mac or Linux
   cp .env.example .env
   ```

   ```powershell
   # Windows
   copy .env.example .env
   ```

5. Open `.env` in a text editor and paste your key:

   ```
   ANTHROPIC_API_KEY=your-key-here
   ```

6. Start Roadie: double-click `Start-Mac.command` or `Start-Windows.bat`, or run `npm run dev`. If it was already running, close its window first.

## Option B: Claude subscription

1. Install Claude Code.

   ```sh
   # Mac or Linux
   curl -fsSL https://claude.ai/install.sh | bash
   ```

   ```powershell
   # Windows PowerShell
   irm https://claude.ai/install.ps1 | iex
   ```

2. Open a new terminal, run `claude`, and sign in with your Claude account in the browser window that opens.
3. Check that it worked with `claude auth status`.
4. Don't create a `.env` file, or leave the key in it empty. If a key is set, Roadie uses the key instead of your subscription.
5. Start Roadie: double-click `Start-Mac.command` or `Start-Windows.bat`, or run `npm run dev`.

## Check that it works

Open http://localhost:5173 and go to **Settings** (the gear). It says whether Roadie is using your API key or your Claude Code sign-in. Then open any roadmap and start a lesson.

## Keep your key safe

- Your key is like a password: anyone who has it can spend your money.
- Only put it in `.env`. Git ignores that file, so it won't be uploaded.
- Never put it in `.env.example`, in the code, in a screenshot or in a chat.
- If it leaks, delete it in the Console straight away and create a new one.

## If something goes wrong

| Message | What to do |
|---|---|
| Claude is not signed in on this computer | Follow option A or B above |
| Claude rejected your API key | Copy the key into `.env` again with no spaces or quotes, then restart |
| Your Claude API account needs attention | Add credit under Billing in the Console |
| You've reached your Claude plan's usage limit | Wait for the time shown. Saved lessons still open |
| Your Claude plan can't use the selected model | Pick another model in Settings |

To use less, choose **Haiku** in Settings. Lessons are saved after they're written, so reopening one costs nothing.
