import sys
from gradio_client import Client, handle_file

SPACE = 'johnnysins123/DdermaAI'  # point at your STAGING space
if len(sys.argv) < 2:
    raise SystemExit('Usage: python test_space.py path/to/image.jpg')
client = Client(SPACE)
print(client.predict(handle_file(sys.argv[1]), '', '', '', api_name='/predict_v2'))
