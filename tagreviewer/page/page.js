
  const TYPE_CHOICES = [["all", "All", ["scene", "image"]], ["scene", "Scenes", ["scene"]], ["image", "Pictures", ["image"]]];
  const SHOWN = "tagreviewer-types";
  const MODE = "tagreviewer-mode";
  const MODE_CHOICES = [["wrong", "Wrong tags"], ["missing", "Missing tags"]];
  const HELP = {
    wrong: "Tags that don't seem to fit. Yes keeps the tag, No takes it off.",
    missing: "Your 50 most used tags, where something looks like it lacks one. Yes adds the tag, No leaves it off.",
  };

  // a choice kept in the browser, one of `choices`' first columns
  function useKept(name, choices) {
    const [value, setValue] = React.useState(() => {
      try { return window.localStorage.getItem(name) || choices[0][0]; } catch (e) { return choices[0][0]; }
    });
    const pick = (next) => {
      setValue(next);
      try { window.localStorage.setItem(name, next); } catch (e) { /* private mode: not kept */ }
    };
    return [choices.some(([v]) => v === value) ? value : choices[0][0], pick];
  }
  const choose = (label, choices, [value, pick]) =>
    h(Segments, { label, options: choices.map(([v, name]) => ({ value: v, name })), isOn: (v) => v === value, onPick: pick });

  const checkTags = () => gql("mutation($a: Map) { runPluginTask(plugin_id: \"stashnet\", description: \"Check tags\", args_map: $a) }",
    { a: { mode: "find_doubts" } }).then((data) => data.runPluginTask);

  // why the page can't work yet, as one card, else null
  function blocked(health, error) {
    if (error) return ["StashNet didn't answer", "Install StashNet from Settings → Plugins, then reload.", "/settings?tab=plugins", "Plugins"];
    if (!StashNet.can(health, "doubts")) return ["StashNet is too old", "TagReviewer needs StashNet 0.40 or later: update it in Settings → Plugins.", "/settings?tab=plugins", "Plugins"];
    if (health.features?.search === false) return ["Visual search is off", "Turn it on under Features on the StashNet page, then run Update search index.", STASHNET_PATH, "StashNet"];
    if (!health.search?.pictures) return ["Nothing is indexed yet", "Run Update search index on the StashNet page.", STASHNET_PATH, "StashNet"];
    return null;
  }

  function ReviewPage() {
    const version = usePluginVersion();
    const [health, setHealth] = React.useState(null);
    const [error, setError] = React.useState(null);
    React.useEffect(() => { StashNet.health().then(setHealth).catch((e) => setError(e.message)); }, []);
    const problem = (health || error) && blocked(health, error);

    return h("div", { className: "container-fluid tagreviewer-page", ref: (el) => readTheme(el, "tr") },
      h(Title, { text: "TagReviewer", docs: `${DOCS}${PAGE_DOCS}`, to: STASHNET_PATH, toLabel: "← StashNet", version, repo: "evolite/tagreviewer" }),
      problem ? h(Card, null, h(Row, { state: "warn", name: problem[0], sub: problem[1] },
        h(Link, { to: problem[2], className: "btn btn-secondary btn-sm" }, problem[3])))
        : health && h(Review));
  }

  function Review() {
    const toast = useToast();
    const mode = useKept(MODE, MODE_CHOICES);
    const shown = useKept(SHOWN, TYPE_CHOICES);
    const [kind] = mode;
    const types = TYPE_CHOICES.find(([value]) => value === shown[0])[2];
    const [checked, setChecked] = React.useState(0);
    const review = useReview(kind, types, checked, toast);
    const { info, loading, doubt } = review;
    const never = info.problem === "not_checked";
    const failure = info.error || (info.problem && !never && stashNetProblem(info.problem).text);

    let checkedSub = "Finds the tags to ask about, in both modes. It takes a few minutes, and changes nothing in your library.";
    if (never) checkedSub = `Not checked yet. ${checkedSub}`;
    else if (info.builtAt) checkedSub = `Last checked ${new Date(info.builtAt * 1000).toLocaleDateString()}. Check again after tagging more.`;

    const stage = !never && !failure && (loading || doubt);
    const check = h(TaskButton, { label: never ? "Check tags" : "Check again", run: checkTags, title: checkedSub,
      done: () => setChecked((n) => n + 1) });

    return h(React.Fragment, null,
      // without a picture to sit on, the check has a card of its own
      !stage && h(Card, null, h(Row, { state: never ? "run" : "info", name: "Check tags", sub: checkedSub }, check)),
      h(Card, null,  // what to be asked about
      h(Row, { state: "info", name: "Ask about", sub: HELP[kind] }, choose("Ask about", MODE_CHOICES, mode)),
      h(Row, {
        state: failure ? "warn" : !never && !loading && !doubt ? "ok" : "info",
        name: "To review", sub: failure || "Keys: ← No, → Yes, ↓ Skip, Z Undo.",
        value: !loading && !never && !failure ? `${number(Math.max(0, info.total))} left` : null,
      },
      choose("Show", TYPE_CHOICES, shown))),
      !never && !failure && (stage ? h(Stage, { review, kind, check })
        : h(Card, null, h(Row, { state: "ok", name: "Nothing left to ask.", sub: "Check again after tagging more, or choose All." },
          review.canUndo && h(Button, { size: "sm", variant: "secondary", onClick: review.undo }, "Undo")))),
      h(StashTasks, { docs: PAGE_DOCS }));
  }

  api.register.route(PATH, ReviewPage);

  addToolsEntries([[PATH, "TagReviewer"]]);
})();
