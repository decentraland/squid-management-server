import { promoteSquidHandler, stopSquidHandler } from '../../src/controllers/handlers/squid-handler'
import { ISquidComponent } from '../../src/ports/squids/types'
import { StatusCode } from '../../src/types'

const INVALID_NAMES = [
  ['is not a squid service', 'marketplace-server'],
  ['has no slot', 'marketplace-squid-server-'],
  ['has no project', '-squid-server-a'],
  ['contains quotes', "market'place-squid-server-a"],
  ['contains spaces', 'marketplace-squid-server-a blue'],
  ['contains uppercase letters', 'Marketplace-squid-server-a']
]

const HANDLERS = [
  { action: 'promoting', handler: promoteSquidHandler, method: 'promote' as const, fallback: 'Could not promote the squid' },
  { action: 'stopping', handler: stopSquidHandler, method: 'downgrade' as const, fallback: 'Could not stop the squid' }
]

describe.each(HANDLERS)('when $action a squid', ({ handler, method, fallback }) => {
  let operationMock: jest.Mock
  let squids: ISquidComponent
  let id: string

  beforeEach(() => {
    operationMock = jest.fn()
    squids = { [method]: operationMock } as unknown as ISquidComponent
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  function callHandler() {
    return handler({ components: { squids }, params: { id } })
  }

  describe.each([
    'marketplace-squid-server-a-blue-92e812a',
    'trades-squid-server-b-green-abc1234',
    'credits-squid-server-a-blue-1',
    'registry-squid-server-b-blue-92e812a'
  ])('and the service name is %s', name => {
    beforeEach(() => {
      id = name
      operationMock.mockResolvedValueOnce(undefined)
    })

    it('should respond with a 200', async () => {
      expect(await callHandler()).toEqual({ status: StatusCode.OK })
    })

    it('should run the operation on that service', async () => {
      await callHandler()
      expect(operationMock).toHaveBeenCalledWith(name)
    })
  })

  describe.each(INVALID_NAMES)('and the service name %s', (_, name) => {
    beforeEach(() => {
      id = name
    })

    it('should respond with a 400 and the expected format', async () => {
      expect(await callHandler()).toEqual({
        status: StatusCode.BAD_REQUEST,
        body: { message: 'Invalid squid service name. Expected format: <project>-squid-server-<slot>.' }
      })
    })

    it('should not run the operation', async () => {
      await callHandler()
      expect(operationMock).not.toHaveBeenCalled()
    })
  })

  describe('and the operation fails without an error message', () => {
    beforeEach(() => {
      id = 'marketplace-squid-server-a-blue-92e812a'
      jest.spyOn(console, 'error').mockImplementation(() => undefined)
      operationMock.mockRejectedValueOnce(undefined)
    })

    it('should respond with a 400 and the default message', async () => {
      expect(await callHandler()).toEqual({ status: StatusCode.BAD_REQUEST, body: { message: fallback } })
    })
  })
})
