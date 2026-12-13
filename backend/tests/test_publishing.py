from test_api import client, execute, login, start


def test_full_test_publishing_and_versioned_attempt_integrity(client):
    # Synthetic content is written only into the isolated test database.
    ids = [f'fixture-{index}' for index in range(100)]
    async def prepare(unit):
        for index, question_id in enumerate(ids):
            question = {'id': question_id, 'subject': 'POL', 'topic': 'Synthetic test fixture', 'question': f'Which option is labelled A in fixture number {index}?', 'options': ['Option A', 'Option B', 'Option C', 'Option D'], 'answer': 0, 'explanation': 'The first option is labelled A.', 'source': 'Synthetic test data only', 'reviewed': True, 'version': 1, 'isCurrent': True, 'archived': False}
            await unit.put('questions', question, create=True)
    execute(client, prepare)
    login(client, teacher=True)
    assert client.patch('/api/v1/admin/tests/pol', json={'questionIds': ids}).status_code == 200
    published = client.post('/api/v1/admin/tests/pol/publish')
    assert published.status_code == 200, published.text
    assert client.patch('/api/v1/admin/tests/pol', json={'questionIds': ids}).status_code == 409
    login(client)
    attempt = start(client)
    assert len(attempt['questions']) == 100
    login(client, teacher=True)
    edited = client.patch('/api/v1/admin/questions/fixture-0', json={'subject': 'POL', 'topic': 'Synthetic test fixture', 'question': 'Updated fixture question: choose option B instead.', 'options': ['Option A', 'Option B', 'Option C', 'Option D'], 'answer': 1, 'explanation': 'The updated question requests option B.', 'reviewed': True})
    assert edited.status_code == 200
    new_version = client.post('/api/v1/admin/tests/pol/new-version')
    assert new_version.status_code == 200, new_version.text
    version = new_version.json()
    assert version['questionIds'][0] == edited.json()['id']
    assert client.post(f"/api/v1/admin/tests/{version['id']}/publish").status_code == 200
    login(client)
    available = client.get('/api/v1/student/dashboard').json()['tests']
    assert any(test['id'] == version['id'] for test in available)
    assert not any(test['id'] == 'pol' for test in available)
    # The older attempt still scores against the older immutable question version.
    submitted = client.post(f"/api/v1/attempts/{attempt['id']}/submit", json={'revision': 0, 'answers': {'fixture-0': 0}})
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()['result']['correct'] == 1
    review = client.get(f"/api/v1/attempts/{attempt['id']}/review").json()
    assert review[0]['answer'] == 0
