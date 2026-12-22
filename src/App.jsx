import { useEffect, useState } from "react";
import Landing from "./components/Landing.jsx";
import TreeView from "./components/TreeView.jsx";

const readId = () => new URLSearchParams(location.search).get("t");

export default function App() {
  const [treeId, setTreeId] = useState(readId);
  useEffect(() => {
    const onPop = () => setTreeId(readId());
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  const open = (id) => {
    history.pushState(null, "", id ? `?t=${id}` : location.pathname);
    setTreeId(id);
  };
  return treeId ? <TreeView treeId={treeId} onExit={() => open(null)} /> : <Landing onOpen={open} />;
}
