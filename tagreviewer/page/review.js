
  const BATCH = 100;  // doubts asked for at a time
  const KINDS = {
    scene: { find: "findScenes", list: "scenes", update: "bulkSceneUpdate", input: "BulkSceneUpdateInput",
      fields: "id title tags { id name } paths { stream screenshot preview } files { basename duration }" },
    image: { find: "findImages", list: "images", update: "bulkImageUpdate", input: "BulkImageUpdateInput",
      fields: "id title tags { id name } paths { image thumbnail } visual_files { __typename ... on VideoFile { basename } ... on ImageFile { basename } }" },
  };
  const key = (d) => `${d.type}:${d.id}:${d.tag}`;

  // each doubt with its item as Stash has it now; one whose item is gone or no longer has the tag is left out
  async function withItems(doubts) {
    const items = {};
    await Promise.all(Object.entries(KINDS).map(async ([type, kind]) => {
      const ids = [...new Set(doubts.filter((d) => d.type === type).map((d) => d.id))];
      if (!ids.length) return;
      // asked by filter, not by ids: Stash refuses a whole list of ids when one of them was deleted
      const data = await gql(`query($f: ${type === "scene" ? "SceneFilterType" : "ImageFilterType"}) { ${kind.find}(${type}_filter: $f, filter: { per_page: -1 }) { ${kind.list} { ${kind.fields} } } }`,
        { f: ids.reduceRight((rest, id) => ({ id: { value: Number(id), modifier: "EQUALS" }, ...(rest && { OR: rest }) }), null) });
      data[kind.find][kind.list].forEach((row) => { items[`${type}:${row.id}`] = row; });
    }));
    return doubts.map((d) => {
      const item = items[`${d.type}:${d.id}`];
      const tag = item?.tags.find((t) => t.name === d.tag);
      return tag && { ...d, item, tagId: tag.id };
    }).filter(Boolean);
  }

  const changeTag = (doubt, mode) => {
    const kind = KINDS[doubt.type];
    return gql(`mutation($i: ${kind.input}!) { ${kind.update}(input: $i) { id } }`,
      { i: { ids: [doubt.id], tag_ids: { ids: [doubt.tagId], mode } } });
  };
  const tell = async (doubt, answer) => {
    const reply = await stashnet({ mode: "answer_doubt", item: { type: doubt.type, id: doubt.id }, tag: doubt.tag, answer });
    if (reply.problem) throw new Error(stashNetProblem(reply.problem).text);
  };

  // the video or picture asked about; a scene starts a fifth of the way in, past its intro
  function Media({ doubt }) {
    const { type, item } = doubt;
    const clip = type === "image" && item.visual_files?.[0]?.__typename === "VideoFile";
    const [broken, setBroken] = React.useState(false);
    if (type === "image" && !clip) return h("img", { className: "tagreviewer-media", src: item.paths.image, alt: "" });
    const src = clip ? item.paths.image : broken ? item.paths.preview : item.paths.stream;
    return h("video", {
      className: "tagreviewer-media", src, poster: clip ? item.paths.thumbnail : item.paths.screenshot,
      controls: true, autoPlay: true, loop: true, muted: true, playsInline: true,
      onError: () => setBroken(true),  // a file the browser can't play: Stash's preview
      onLoadedMetadata: (e) => { if (type === "scene" && !broken) e.target.currentTime = (item.files?.[0]?.duration || 0) / 5; },
    });
  }

  const itemName = ({ item }) => item.title || item.files?.[0]?.basename || item.visual_files?.[0]?.basename || `#${item.id}`;

  // Goes through the doubts of `types`, the least likely first. `checked` changes when StashNet has checked again.
  function useReview(types, checked, toast) {
    const [queue, setQueue] = React.useState(null);  // null: asking
    const [at, setAt] = React.useState(0);
    const [info, setInfo] = React.useState({});  // StashNet's problem, built_at and total
    const history = React.useRef([]);  // [{doubt, answer}] of this visit, for Undo
    const skipped = React.useRef(0);
    const saving = React.useRef(Promise.resolve());  // answers are saved one after another, in order
    const [round, setRound] = React.useState(0);

    // another kind chosen, or StashNet checked again: from the start
    React.useEffect(() => {
      setQueue(null);
      history.current = [];
      skipped.current = 0;
      setRound((n) => n + 1);
    }, [types.join(), checked]);

    React.useEffect(() => {
      if (!round) return undefined;
      let alive = true;
      (async () => {
        await saving.current;
        // skipped doubts are still StashNet's first ones: asked past them
        const reply = await stashnet({ mode: "doubts", types, limit: BATCH, offset: skipped.current });
        const found = reply.problem ? [] : await withItems(reply.items);
        if (!alive) return;
        setInfo({ problem: reply.problem, builtAt: reply.built_at, total: reply.total - skipped.current, got: reply.items.length });
        setAt(0);
        setQueue(found);
      })().catch((e) => { if (alive) { setInfo({ error: e.message }); setQueue([]); } });
      return () => { alive = false; };
    }, [round]);

    const doubt = queue?.[at];
    // the batch is done and StashNet has more: the next one
    React.useEffect(() => {
      if (queue && !doubt && info.got === BATCH) { setQueue(null); setRound((n) => n + 1); }
    }, [queue, doubt]);

    const save = (work, what) => {
      saving.current = saving.current.then(work).catch((e) => toast.error(new Error(`${what}: ${e.message}`)));
    };
    function answer(said) {
      if (!doubt) return;
      history.current.push({ doubt, answer: said });
      setAt(at + 1);
      setInfo((i) => ({ ...i, total: i.total - 1 }));
      if (said === "skip") { skipped.current += 1; return; }
      save(async () => {
        if (said === "no") await changeTag(doubt, "REMOVE");
        await tell(doubt, said);
      }, said === "no" ? `${doubt.tag} wasn't taken off` : "Your answer wasn't saved");
    }
    function undo() {
      const last = history.current.pop();
      if (!last) return;
      const { doubt: back, answer: said } = last;
      if (said === "skip") skipped.current -= 1;
      else {
        save(async () => {
          if (said === "no") await changeTag(back, "ADD");
          await tell(back, "clear");
        }, "Couldn't undo");
        if (said === "no") toast.success(`${back.tag} is back on ${itemName(back)}`);
      }
      setInfo((i) => ({ ...i, total: i.total + 1 }));
      // it may be from the batch before: put it in front
      const here = queue.findIndex((d) => key(d) === key(back));
      if (here >= 0) setAt(here);
      else { setQueue([back, ...(queue || [])]); setAt(0); }
    }
    return { loading: !queue, doubt, next: queue?.[at + 1], info, answer, undo, canUndo: history.current.length > 0 };
  }

  const KEYS = { left: "no", right: "yes", down: "skip" };

  function Stage({ review }) {
    const { doubt, next, answer, undo, canUndo, loading } = review;
    const latest = React.useRef(review);
    latest.current = review;
    React.useEffect(() => {
      const keys = api.libraries.Mousetrap;
      if (!keys) return undefined;
      Object.entries(KEYS).forEach(([k, said]) => keys.bind(k, () => { latest.current.answer(said); return false; }));
      keys.bind("z", () => { latest.current.undo(); return false; });
      return () => keys.unbind([...Object.keys(KEYS), "z"]);
    }, []);
    // the next picture is fetched while this one is looked at
    React.useEffect(() => {
      if (next?.type === "image") new window.Image().src = next.item.paths.image;
    }, [next && key(next)]);

    const side = (said, label, variant, title) => h(Button, {
      variant, className: `tagreviewer-answer tagreviewer-${said}`, disabled: !doubt, title, onClick: () => answer(said),
    }, icon(said === "yes" ? SOLID.faCheck : SOLID.faTimes), h("span", null, label));

    return h(BsCard, { className: "tagreviewer-stage" },
      side("no", "No", "danger", "Take the tag off (←)"),
      h("div", { className: "tagreviewer-screen" },
        doubt ? h(Media, { key: key(doubt), doubt }) : loading && Loading ? h(Loading, { message: "" }) : null),
      side("yes", "Yes", "secondary", "The tag is right: keep it (→)"),
      h("div", { className: "tagreviewer-question" },
        h("h4", null, doubt ? h(React.Fragment, null, "Is this ", h(Link, { to: `/tags/${doubt.tagId}` }, doubt.tag), "?") : "\u00a0"),
        h("div", { className: "small text-muted" }, doubt ? h(Link, { to: `/${doubt.type}s/${doubt.id}` }, itemName(doubt)) : "\u00a0")),
      h("div", { className: "tagreviewer-more" },
        h(Button, { size: "sm", variant: "secondary", disabled: !canUndo, onClick: undo, title: "Undo (Z)" }, "Undo"),
        h(Button, { size: "sm", variant: "secondary", disabled: !doubt, onClick: () => answer("skip"), title: "Ask another time (↓)" }, "Skip")));
  }
