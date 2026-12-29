"""Exercise the real stdio protocol against a disposable export."""
import json
from pathlib import Path
import sys
import tempfile
import unittest

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


class ToolsTest(unittest.IsolatedAsyncioTestCase):
    async def test_read_only(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "tracker.json"
            job = dict(id="1", company="Example", title="Engineer", stage="Interview",
                       location="India", description="Java AWS sensitive", contact="sensitive")
            data = dict(jobs=[job, dict(job, id="2", archived=True)],
                        tasks=[dict(job="1", title="sensitive", due="2027-01-01", done=False)])
            path.write_text(json.dumps(data))
            params = StdioServerParameters(command=sys.executable,
                args=[str(Path(__file__).with_name("career_mcp.py"))],
                env={"CAREEROS_EXPORT": str(path)})
            async with stdio_client(params) as streams, ClientSession(*streams) as client:
                await client.initialize()
                tools = (await client.list_tools()).tools
                self.assertEqual({t.name for t in tools}, {"stage_counts", "find_roles", "open_reminders"})
                for tool in tools:
                    self.assertTrue(tool.annotations.readOnlyHint)
                    args = {"query": "Java"} if tool.name == "find_roles" else {}
                    result = await client.call_tool(tool.name, args)
                    self.assertFalse(result.isError)
                    self.assertIn("Interview", result.model_dump_json())
                    self.assertNotIn("sensitive", result.model_dump_json())
                self.assertEqual(json.loads(path.read_text()), data)


if __name__ == "__main__":
    unittest.main()
