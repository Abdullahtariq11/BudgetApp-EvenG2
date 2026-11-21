import {
  waitForEvenAppBridge,
  TextContainerProperty,
  CreateStartUpPageContainer,
  OsEventTypeList,
} from '@evenrealities/even_hub_sdk'

const bridge = await waitForEvenAppBridge()

const headerText = new TextContainerProperty({
  xPosition: 16,
  yPosition: 12,
  width: 544,
  height: 32,
  borderWidth: 0,
  paddingLength: 4,
  containerID: 3,
  containerName: 'appHeader',
  content: 'BUDGET APP',
  isEventCapture: 0,
})

const leftText = new TextContainerProperty({
  xPosition: 16,
  yPosition: 56,
  width: 216,
  height: 216,
  borderWidth: 0,
  borderColor: 5,
  paddingLength: 4,
  containerID: 1,
  containerName: 'leftContainer',
  content: [
    'MONTHLY BUDGET',
    '',
    '$760 remaining',
    '━━━━━───',
    '62% spent',
    '$1,240 spent',
    'of $2,000',
  ].join('\n'),
  isEventCapture: 1,
})

const rightText = new TextContainerProperty({
  xPosition: 248,
  yPosition: 56,
  width: 312,
  height: 216,
  borderWidth: 0,
  borderColor: 5,
  paddingLength: 4,
  containerID: 2,
  containerName: 'rightContainer',
  content: [
    'SPENDING BY CATEGORY',
    'Groceries: $400',
    'Dining: $300',
    'Entertainment: $200',
    'Utilities: $150',
    'Transportation: $100',
    'Other: $90',
  ].join('\n'),
  isEventCapture: 0,
})

const result = await bridge.createStartUpPageContainer(
  new CreateStartUpPageContainer({
    containerTotalNum: 3,
    textObject: [headerText, leftText, rightText],
  }),
)

console.log('Page created:', result === 0 ? 'success' : `failed (${result})`)

const unsubscribe = bridge.onEvenHubEvent(event => {
  const sysType = event.sysEvent?.eventType
  const textType = event.textEvent?.eventType

  if (sysType === OsEventTypeList.DOUBLE_CLICK_EVENT || textType === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    bridge.shutDownPageContainer(1)
    return
  }

  if (sysType === OsEventTypeList.SYSTEM_EXIT_EVENT || sysType === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    unsubscribe()
  }
})
